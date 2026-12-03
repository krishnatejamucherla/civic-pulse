import User from '../models/User.js';

const ngoMiddleware = async (req, res, next) => {
  try {
    const user = await User.findById(req.user?.userId);

    if (!user || user.role !== 'ngo') {
      return res.status(403).json({
        error: 'NGO account required',
      });
    }

    if (user.ngoApprovalStatus !== 'Approved') {
      return res.status(403).json({
        error: 'Your NGO account has not been approved.',
        approvalStatus: user.ngoApprovalStatus || 'Pending Approval',
      });
    }

    req.ngo = user;
    next();
  } catch (error) {
    console.error('NGO authorization error:', error.message);

    return res.status(500).json({
      error: 'Could not verify NGO permissions',
    });
  }
};

export default ngoMiddleware;
