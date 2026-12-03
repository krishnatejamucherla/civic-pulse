import mongoose from 'mongoose';

const ngoInterestSchema = new mongoose.Schema(
  {
    ngo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    issue: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Issue',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['Interested', 'Withdrawn'],
      default: 'Interested',
    },
  },
  { timestamps: true }
);

ngoInterestSchema.index({ ngo: 1, issue: 1 }, { unique: true });

export default mongoose.model('NgoInterest', ngoInterestSchema);
