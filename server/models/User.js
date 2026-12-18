
import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
    },

    role: {
      type: String,
      enum: ['citizen', 'department', 'admin', 'ngo'],
      default: 'citizen',
    },

    department: {
      type: String,
      enum: [
        'Roads Department',
        'Streetlight Department',
        'Sanitation Department',
        'Water Supply Department',
        'General Department',
      ],
      default: null,
    },

    organizationName: {
      type: String,
      trim: true,
      default: '',
    },

    serviceAreas: {
      type: [String],
      default: [],
    },

    supportedCategories: {
      type: [String],
      default: [],
    },

    ngoApprovalStatus: {
      type: String,
      enum: ['Pending Approval', 'Approved', 'Rejected', null],
      default: null,
    },

    // Password reset fields
passwordResetTokenHash: {
  type: String,
  default: null,
},

city: {
  type: String,
  trim: true,
},

passwordResetExpires: {
  type: Date,
  default: null,
},
  },
  {
    timestamps: true,
  }
);

const User = mongoose.model('User', userSchema);

export default User;
