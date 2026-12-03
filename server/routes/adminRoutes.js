import express from 'express';
import mongoose from 'mongoose';
import User from '../models/User.js';
import authMiddleware from '../middleware/authMiddleware.js';
import adminMiddleware from '../middleware/adminMiddleware.js';

const router = express.Router();

// All routes in this file require a valid administrator account.
router.use(authMiddleware, adminMiddleware);

// GET /api/admin/ngos
// List NGO applications, optionally filtered by approval status.
router.get('/ngos', async (req, res) => {
  try {
    const allowedStatuses = [
      'Pending Approval',
      'Approved',
      'Rejected',
    ];

    const filter = { role: 'ngo' };
    const { status } = req.query;

    if (status) {
      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
          error: 'Invalid NGO approval status',
        });
      }

      filter.ngoApprovalStatus = status;
    }

    const ngos = await User.find(filter)
      .select(
        'name email organizationName serviceAreas supportedCategories ngoApprovalStatus createdAt'
      )
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json(ngos);
  } catch (error) {
    console.error('Fetch NGO applications error:', error.message);

    return res.status(500).json({
      error: 'Could not fetch NGO applications',
    });
  }
});

// PATCH /api/admin/ngos/:id/approval
// Approve or reject an NGO application.
router.patch('/ngos/:id/approval', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        error: 'Invalid NGO ID',
      });
    }

    if (!['Approved', 'Rejected'].includes(status)) {
      return res.status(400).json({
        error: 'Status must be Approved or Rejected',
      });
    }

    const ngo = await User.findOneAndUpdate(
      {
        _id: id,
        role: 'ngo',
      },
      {
        $set: { ngoApprovalStatus: status },
      },
      {
        new: true,
        runValidators: true,
      }
    ).select(
      'name email organizationName serviceAreas supportedCategories ngoApprovalStatus createdAt'
    );

    if (!ngo) {
      return res.status(404).json({
        error: 'NGO application not found',
      });
    }

    return res.status(200).json({
      message: `NGO application ${status.toLowerCase()} successfully`,
      ngo,
    });
  } catch (error) {
    console.error('Update NGO approval error:', error.message);

    return res.status(500).json({
      error: 'Could not update NGO approval status',
    });
  }
});

export default router;
