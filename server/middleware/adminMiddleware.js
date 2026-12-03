import User from '../models/User.js';

const adminMiddleware = async (req, res, next) => {
  try {
    const user = await User.findById(req.user?.userId).select('role');

    if (!user || user.role !== 'admin') {
      return res.status(403).json({
        error: 'Administrator access required',
      });
    }

    next();
  } catch (error) {
    console.error('Admin authorization error:', error.message);

    return res.status(500).json({
      error: 'Could not verify administrator permissions',
    });
  }
};

export default adminMiddleware;
