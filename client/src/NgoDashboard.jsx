
import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  HandHeart,
  LogOut,
  MapPin,
  RefreshCw,
  ShieldCheck,
  ClipboardList,
} from 'lucide-react';
import './NgoDashboard.css';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const API = `${API_BASE}/api/ngo`;

const AVAILABLE_CATEGORIES = [
  'Road Damage / Potholes',
  'Streetlight Fault',
  'Garbage Overflow',
  'Water Supply Issue',
];

function NgoDashboard({ token, user, onLogout }) {
  const [issues, setIssues] = useState([]);
  const [interests, setInterests] = useState([]);
  const [assignedIssues, setAssignedIssues] = useState([]);

  const [activeTab, setActiveTab] = useState('complaints');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [savingId, setSavingId] = useState(null);

  const [resolutionForms, setResolutionForms] = useState({});
  const [submittingResolutionId, setSubmittingResolutionId] = useState(null);
const [verification, setVerification] = useState(null);
const [verificationProgress, setVerificationProgress] = useState(0);
  const [supportedCategories, setSupportedCategories] = useState(
    user?.supportedCategories || []
  );

  const [savingCategories, setSavingCategories] = useState(false);
  const [serviceCity, setServiceCity] = useState(user?.city || '');
  const [savedServiceCity, setSavedServiceCity] = useState(
    user?.city || ''
  );
  const [savingLocation, setSavingLocation] = useState(false);

  const approvalStatus = user?.ngoApprovalStatus || 'Pending Approval';
  const approved = approvalStatus === 'Approved';

  // LOAD ALL NGO DATA
  
const loadData = useCallback(async () => {
  if (!approved) return;

  setLoading(true);
  setError('');

  try {
    const headers = {
      Authorization: `Bearer ${token}`,
    };

    const [
      issueResponse,
      interestResponse,
      assignedResponse,
    ] = await Promise.all([
      axios.get(`${API}/issues`, { headers }),
      axios.get(`${API}/interests`, { headers }),
      axios.get(`${API}/assigned-issues`, { headers }),
    ]);

    setIssues(
      Array.isArray(issueResponse.data)
        ? issueResponse.data
        : []
    );

    setInterests(
      Array.isArray(interestResponse.data)
        ? interestResponse.data
        : []
    );

    setAssignedIssues(
      Array.isArray(assignedResponse.data)
        ? assignedResponse.data
        : []
    );
  } catch (err) {
    console.error('NGO dashboard loading failed:', {
      url: err.config?.url,
      status: err.response?.status,
      response: err.response?.data,
      message: err.message,
    });

    setError(
      `${err.config?.url || 'NGO API'} | Status: ${
        err.response?.status || 'No response'
      } | ${
        err.response?.data?.error ||
        err.message ||
        'Unknown error'
      }`
    );
  } finally {
    setLoading(false);
  }
}, [approved, token]);
useEffect(() => {
  loadData();
}, [loadData]);
// AI VERIFICATION POPUP PROGRESS AND AUTO-CLOSE
useEffect(() => {
  if (!verification) return;

  if (verification.status === 'pending') {
    const timer = setInterval(() => {
      setVerificationProgress((previous) =>
        Math.min(previous + 1, 95)
      );
    }, 700);

    return () => clearInterval(timer);
  }

  const timer = setTimeout(() => {
    setVerification(null);
    setVerificationProgress(0);
  }, 6000);

  return () => clearTimeout(timer);
}, [verification]);

  // SAVE SUPPORTED CATEGORIES
  const saveSupportedCategories = async () => {
    setSavingCategories(true);
    setError('');
    setMessage('');

    try {
      const response = await axios.put(
        `${API}/supported-categories`,
        { supportedCategories },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setSupportedCategories(
        response.data.supportedCategories || []
      );

      setMessage('Your supported services have been updated.');
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Unable to update supported services.'
      );
    } finally {
      setSavingCategories(false);
    }
  };

  // SAVE SERVICE CITY
  const saveServiceLocation = async () => {
    if (!serviceCity.trim()) {
      setError('Please enter a service city.');
      return;
    }

    setSavingLocation(true);
    setError('');
    setMessage('');

    try {
      const response = await axios.put(
        `${API}/service-location`,
        { city: serviceCity.trim() },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setSavedServiceCity(response.data.city);
      setServiceCity(response.data.city);

      setMessage('Your service location has been updated.');
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Unable to update service location.'
      );
    } finally {
      setSavingLocation(false);
    }
  };

  // EXPRESS INTEREST AND AUTOMATICALLY GET ASSIGNED
  const expressInterest = async (issueId) => {
    setSavingId(issueId);
    setError('');
    setMessage('');

    try {
      const response = await axios.post(
        `${API}/issues/${issueId}/interest`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setMessage(
        response.data.message ||
          'Interest submitted successfully.'
      );

      await loadData();

      if (response.data.issue?.assignedNgo) {
        setActiveTab('assigned');
      }
    } catch (err) {
      setError(
        err.response?.data?.error ||
          'Could not submit your interest. Please try again.'
      );

      await loadData();
    } finally {
      setSavingId(null);
    }
  };

  
  // NGO SUBMITS RESOLUTION NOTE, REPAIR PHOTO AND GPS LOCATION
 // NGO SUBMITS RESOLUTION AND VERIFIES REPAIR PHOTO
const submitResolution = async (issueId) => {
  const form = resolutionForms[issueId];

  if (!form?.note?.trim()) {
    setError('Please enter a resolution note.');
    return;
  }

  if (!form?.photo) {
    setError('Please upload a repair photo.');
    return;
  }

  setSubmittingResolutionId(issueId);
  setError('');
  setMessage('');

  // Open AI verification popup
  setVerificationProgress(0);
  setVerification({
    status: 'pending',
    reason: '',
  });

  try {
    const formData = new FormData();

    formData.append('note', form.note.trim());
    formData.append('repairImage', form.photo);

    const response = await axios.post(
      `${API}/assigned-issues/${issueId}/submit-resolution`,
      formData,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    // Successful AI verification
    setVerificationProgress(100);

    setVerification({
      status: 'verified',
      reason:
        response.data.reason ||
        response.data.message ||
        'The repair photo passed AI verification.',
    });

    setMessage(
      response.data.message ||
        'Resolution accepted successfully.'
    );

    setResolutionForms((previous) => ({
      ...previous,
      [issueId]: {
        note: '',
        photo: null,
      },
    }));

    await loadData();

  } catch (err) {
    const result = String(
      err.response?.data?.result ||
      err.response?.data?.status ||
      ''
    ).toLowerCase();

    const isReview =
      result === 'needs_review' ||
      result === 'needs review';

    const isMismatch =
      result === 'mismatch' ||
      result === 'rejected';

    setVerificationProgress(100);

    setVerification({
      status: isReview
        ? 'review'
        : isMismatch
          ? 'mismatch'
          : 'error',
      reason:
        err.response?.data?.reason ||
        err.response?.data?.error ||
        'Unable to complete AI verification.',
    });

    if (!isReview && !isMismatch) {
      setError(
        err.response?.data?.error ||
        'Could not submit resolution. Please try again.'
      );
    }

    await loadData();

  } finally {
    setSubmittingResolutionId(null);
  }
};
  const interestedIssueIds = new Set(
    interests
      .filter(
        (item) =>
          item.status === 'Interested' &&
          item.issue?._id
      )
      .map((item) => item.issue._id)
  );

  return (
    <div className="ngo-dashboard">
      {/* AI VERIFICATION POPUP */}
{verification && (() => {
  const isPending = verification.status === 'pending';
  const isVerified = verification.status === 'verified';
  const isMismatch = verification.status === 'mismatch';
  const isReview = verification.status === 'review';
  const isError = verification.status === 'error';

  const statusColor = isPending
    ? '#2563eb'
    : isVerified
      ? '#16a34a'
      : isMismatch
        ? '#dc2626'
        : '#d97706';

  const statusTitle = isPending
    ? 'AI IMAGE VERIFICATION'
    : isVerified
      ? 'IMAGE VERIFIED'
      : isMismatch
        ? 'REPORT REJECTED'
        : isReview
          ? 'MANUAL REVIEW REQUIRED'
          : 'VERIFICATION FAILED';

  const statusMessage = isPending
    ? 'Checking your repair photo...'
    : isVerified
      ? 'Your repair photo has passed AI verification.'
      : isMismatch
        ? 'The repair photo does not match the reported issue.'
        : isReview
          ? 'The repair photo needs further manual verification.'
          : 'The verification request could not be completed.';

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        background: 'rgba(15, 23, 42, 0.65)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
    >
      <div
        style={{
          background: '#ffffff',
          width: '100%',
          maxWidth: '440px',
          padding: '32px 26px',
          borderRadius: '18px',
          textAlign: 'center',
          boxShadow: '0 20px 60px rgba(0,0,0,0.25)',
        }}
      >
        {isPending ? (
          <div style={{ fontSize: '48px', marginBottom: '12px' }}>
            🤖
          </div>
        ) : (
          <ShieldCheck
            size={46}
            color={statusColor}
            style={{ marginBottom: '12px' }}
          />
        )}

        <h2
          style={{
            color: statusColor,
            fontSize: '21px',
            margin: '8px 0',
          }}
        >
          {statusTitle}
        </h2>

        <p style={{ color: '#475569', lineHeight: 1.6 }}>
          {statusMessage}
        </p>

        <div
          style={{
            height: '10px',
            background: '#e2e8f0',
            borderRadius: '20px',
            overflow: 'hidden',
            marginTop: '24px',
          }}
        >
          <div
            style={{
              width: `${verificationProgress}%`,
              height: '100%',
              background: statusColor,
              borderRadius: '20px',
              transition: 'width 0.5s ease',
            }}
          />
        </div>

        <p
          style={{
            color: statusColor,
            fontWeight: 700,
            margin: '12px 0',
          }}
        >
          {verificationProgress}%
        </p>

        {!isPending && (
          <div
            style={{
              background: isVerified
                ? '#f0fdf4'
                : isMismatch
                  ? '#fef2f2'
                  : '#fffbeb',
              border: `1px solid ${statusColor}`,
              borderRadius: '10px',
              padding: '13px',
              marginTop: '14px',
              color: statusColor,
            }}
          >
            <strong>
              {isVerified
                ? '✅ RELEVANT — VERIFIED'
                : isMismatch
                  ? '❌ MISMATCH — REPORT REJECTED'
                  : isReview
                    ? '⚠️ NEEDS REVIEW'
                    : '⚠️ VERIFICATION ERROR'}
            </strong>

            {verification.reason && (
              <p
                style={{
                  color: '#374151',
                  marginBottom: 0,
                  marginTop: '8px',
                }}
              >
                {verification.reason}
              </p>
            )}
          </div>
        )}

        <small
          style={{
            display: 'block',
            marginTop: '18px',
            color: '#64748b',
          }}
        >
          {isPending
            ? 'Please wait while AI checks your repair photo.'
            : 'Closing automatically...'}
        </small>
      </div>
    </div>
  );
})()}
      <header className="ngo-header">
        <div className="ngo-brand">
          <span className="ngo-brand-icon">
            <ShieldCheck size={24} />
          </span>

          <div>
            <strong>CivicPulse</strong>
            <small>NGO COMMUNITY PORTAL</small>
          </div>
        </div>

        <div className="ngo-header-actions">
          <span
            className={`ngo-status ngo-status-${
              approvalStatus === 'Approved'
                ? 'approved'
                : approvalStatus === 'Rejected'
                  ? 'rejected'
                  : 'pending'
            }`}
          >
            {approvalStatus}
          </span>

          <button
            className="ngo-button ngo-button-light"
            onClick={onLogout}
          >
            <LogOut size={16} />
            Log out
          </button>
        </div>
      </header>

      <main className="ngo-main">
        <section className="ngo-welcome">
          <div>
            <p className="ngo-eyebrow">
              COMMUNITY PARTNERSHIP
            </p>

            <h1>
              {user?.organizationName || 'NGO Dashboard'}
            </h1>

            <p>
              Welcome, {user?.name}. Help your community by
              connecting with relevant civic complaints.
            </p>
          </div>

          {approved && (
            <button
              className="ngo-button ngo-button-primary"
              onClick={loadData}
              disabled={loading}
            >
              <RefreshCw size={16} />
              {loading ? 'Refreshing...' : 'Refresh'}
            </button>
          )}
        </section>

        {!approved ? (
          <section className="ngo-approval-card">
            {approvalStatus === 'Rejected' ? (
              <AlertCircle size={34} />
            ) : (
              <Clock3 size={34} />
            )}

            <h2>
              {approvalStatus === 'Rejected'
                ? 'Your application was rejected'
                : 'Your application is awaiting approval'}
            </h2>

            <p>
              {approvalStatus === 'Rejected'
                ? 'Your NGO account cannot access volunteering features. Please contact the CivicPulse administrator for further information.'
                : 'Thank you for registering your organization. An administrator must approve your application before you can browse complaints or express interest.'}
            </p>

            <div className="ngo-registration-summary">
              <div>
                <span>Organization</span>
                <strong>
                  {user?.organizationName || 'Not provided'}
                </strong>
              </div>

              <div>
                <span>Contact person</span>
                <strong>
                  {user?.name || 'Not provided'}
                </strong>
              </div>

              <div>
                <span>Email</span>
                <strong>
                  {user?.email || 'Not provided'}
                </strong>
              </div>
            </div>
          </section>
        ) : (
          <>
            {/* NGO STATISTICS */}
            <section className="ngo-stat-grid">
              <article className="ngo-stat-card">
                <span>Matching complaints</span>
                <strong>{issues.length}</strong>
                <small>
                  Unresolved issues in your service areas
                </small>
              </article>

              <article className="ngo-stat-card">
                <span>Your interests</span>
                <strong>
                  {
                    interests.filter(
                      (item) => item.status === 'Interested'
                    ).length
                  }
                </strong>
                <small>
                  Complaints you have expressed interest in
                </small>
              </article>

              <article className="ngo-stat-card">
                <span>Assigned complaints</span>
                <strong>{assignedIssues.length}</strong>
                <small>
                  Complaints assigned to your organization
                </small>
              </article>

              <article className="ngo-stat-card">
                <span>Account status</span>
                <strong className="ngo-approved-text">
                  Approved
                </strong>
                <small>Your NGO access is active</small>
              </article>
            </section>

            {/* NGO SERVICE SETTINGS */}
            <section className="ngo-services-card">
              <div className="ngo-service-location">
                <h3>My Service Location</h3>
                <p>
                  Change the city where your NGO provides
                  services.
                </p>

                <div className="ngo-location-form">
                  <input
                    type="text"
                    value={serviceCity}
                    onChange={(e) =>
                      setServiceCity(e.target.value)
                    }
                    placeholder="Enter service city"
                  />

                  <button
                    className="ngo-button ngo-button-primary"
                    onClick={saveServiceLocation}
                    disabled={savingLocation}
                  >
                    {savingLocation
                      ? 'Saving...'
                      : 'Save Location'}
                  </button>
                </div>
              </div>

              <div className="ngo-saved-service-area">
                <h3>Current Service Area</h3>

                <p>
                  <strong>City:</strong>{' '}
                  {savedServiceCity || 'Not configured'}
                </p>

                <p>
                  <strong>Supported Services:</strong>
                </p>

                {supportedCategories.length === 0 ? (
                  <span>No services selected</span>
                ) : (
                  <div className="ngo-saved-categories">
                    {supportedCategories.map((category) => (
                      <span key={category}>{category}</span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h2>My Supported Services</h2>

                <p>
                  Select the complaint categories your
                  organization can help resolve. Matching
                  complaints will be filtered by your city
                  and selected services.
                </p>
              </div>

              <div className="ngo-services-options">
                {AVAILABLE_CATEGORIES.map((category) => (
                  <label
                    key={category}
                    className="ngo-service-option"
                  >
                    <input
                      type="checkbox"
                      checked={supportedCategories.includes(
                        category
                      )}
                      onChange={(e) => {
                        setSupportedCategories((previous) =>
                          e.target.checked
                            ? [...previous, category]
                            : previous.filter(
                                (item) => item !== category
                              )
                        );
                      }}
                    />

                    <span>{category}</span>
                  </label>
                ))}
              </div>

              <button
                className="ngo-button ngo-button-primary"
                onClick={saveSupportedCategories}
                disabled={savingCategories}
              >
                {savingCategories
                  ? 'Saving services...'
                  : 'Save Supported Services'}
              </button>
            </section>

            {/* NGO DASHBOARD TABS */}
            <nav className="ngo-tabs">
              <button
                className={
                  activeTab === 'complaints' ? 'active' : ''
                }
                onClick={() => setActiveTab('complaints')}
              >
                <AlertCircle size={17} />
                Matching complaints
              </button>

              <button
                className={
                  activeTab === 'interests' ? 'active' : ''
                }
                onClick={() => setActiveTab('interests')}
              >
                <HandHeart size={17} />
                My interests
              </button>

              <button
                className={
                  activeTab === 'assigned' ? 'active' : ''
                }
                onClick={() => setActiveTab('assigned')}
              >
                <ClipboardList size={17} />
                My Assigned Complaints
              </button>
            </nav>

            {error && (
              <div className="ngo-message ngo-error">
                {error}
              </div>
            )}

            {message && (
              <div className="ngo-message ngo-success">
                {message}
              </div>
            )}

            {loading ? (
              <div className="ngo-empty">
                Loading complaints...
              </div>
            ) : activeTab === 'complaints' ? (
              /* MATCHING COMPLAINTS */
              <section className="ngo-issue-list">
                {issues.length === 0 ? (
                  <div className="ngo-empty">
                    <CheckCircle2 size={30} />

                    <h3>No matching complaints found</h3>

                    <p>
                      No unresolved complaints currently
                      match your supported categories and
                      service areas.
                    </p>
                  </div>
                ) : (
                  issues.map((issue) => (
                    <article
                      className="ngo-issue-card"
                      key={issue._id}
                    >
                      <div className="ngo-issue-top">
                        <span className="ngo-category">
                          {issue.category}
                        </span>

                        <span
                          className={`ngo-severity ngo-severity-${String(
                            issue.severity || 'Medium'
                          ).toLowerCase()}`}
                        >
                          {issue.severity || 'Medium'}
                        </span>
                      </div>

                      <h3>
                        {issue.title ||
                          issue.category ||
                          'Civic complaint'}
                      </h3>

                      <p>
                        {issue.description ||
                          'No description provided.'}
                      </p>

                      <div className="ngo-issue-meta">
                        <span>
                          <MapPin size={15} />
                          {issue.location?.address ||
                            'Location not provided'}
                        </span>

                        <span>Status: {issue.status}</span>

                        <span>
                          Reported:{' '}
                          {issue.createdAt
                            ? new Date(
                                issue.createdAt
                              ).toLocaleDateString()
                            : 'Unknown'}
                        </span>
                      </div>

                      <div className="ngo-issue-footer">
                        <span>
                          Department:{' '}
                          {issue.department || 'Not assigned'}
                        </span>

                        <button
                          className="ngo-button ngo-button-primary"
                          disabled={
                            savingId === issue._id ||
                            interestedIssueIds.has(issue._id) ||
                            Boolean(issue.assignedNgo)
                          }
                          onClick={() =>
                            expressInterest(issue._id)
                          }
                        >
                          <HandHeart size={16} />

                          {savingId === issue._id
                            ? 'Assigning...'
                            : issue.assignedNgo
                              ? 'Already assigned'
                              : interestedIssueIds.has(
                                    issue._id
                                  )
                                ? 'Interest submitted'
                                : 'Express interest & Get Assigned'}
                        </button>
                      </div>
                    </article>
                  ))
                )}
              </section>
            ) : activeTab === 'interests' ? (
              /* MY INTERESTS */
              <section className="ngo-issue-list">
                {interests.length === 0 ? (
                  <div className="ngo-empty">
                    <HandHeart size={30} />

                    <h3>No interests submitted yet</h3>

                    <p>
                      Browse matching complaints and express
                      interest in helping.
                    </p>
                  </div>
                ) : (
                  interests.map((item) => (
                    <article
                      className="ngo-issue-card"
                      key={item._id}
                    >
                      <div className="ngo-issue-top">
                        <span className="ngo-category">
                          {item.issue?.category || 'Complaint'}
                        </span>

                        <span className="ngo-status ngo-status-approved">
                          {item.status}
                        </span>
                      </div>

                      <h3>
                        {item.issue?.title ||
                          'Complaint details unavailable'}
                      </h3>

                      <p>
                        {item.issue?.description ||
                          'No description available.'}
                      </p>

                      <div className="ngo-issue-meta">
                        <span>
                          <MapPin size={15} />
                          {item.issue?.location?.address ||
                            'Location not available'}
                        </span>

                        <span>
                          Complaint status:{' '}
                          {item.issue?.status || 'Unavailable'}
                        </span>

                        <span>
                          Interest date:{' '}
                          {item.createdAt
                            ? new Date(
                                item.createdAt
                              ).toLocaleDateString()
                            : 'Unknown'}
                        </span>
                      </div>
                    </article>
                  ))
                )}
              </section>
            ) : (
              /* MY ASSIGNED COMPLAINTS */
              <section className="ngo-issue-list">
                {assignedIssues.length === 0 ? (
                  <div className="ngo-empty">
                    <ClipboardList size={30} />

                    <h3>No complaints assigned yet</h3>

                    <p>
                      Express interest in an eligible complaint.
                      Once your NGO is assigned, it will appear
                      here for tracking and resolution.
                    </p>
                  </div>
                ) : (
                  assignedIssues.map((issue) => (
                    <article
                      className="ngo-issue-card"
                      key={issue._id}
                    >
                      <div className="ngo-issue-top">
                        <span className="ngo-category">
                          {issue.category}
                        </span>

                        <span className="ngo-status ngo-status-approved">
                          {issue.status}
                        </span>
                      </div>

                      <h3>
                        {issue.title || 'Civic complaint'}
                      </h3>

                      <p>{issue.description}</p>

                      <div className="ngo-issue-meta">
                        <span>
                          <MapPin size={15} />
                          {issue.location?.address ||
                            'Location not provided'}
                        </span>

                        <span>
                          Severity: {issue.severity || 'Medium'}
                        </span>

                        <span>
                          Department:{' '}
                          {issue.department || 'Not assigned'}
                        </span>

                        <span>
                          Assigned:{' '}
                          {issue.assignedAt
                            ? new Date(
                                issue.assignedAt
                              ).toLocaleDateString()
                            : 'Unknown'}
                        </span>
                      </div>

                      <div className="ngo-issue-footer">
                        <span>
                          <CheckCircle2 size={16} />
                          Assigned to your organization
                        </span>
                      </div>

                      {/* RESOLUTION FORM */}
                      {issue.status === 'In Progress' && (
                        <div className="ngo-resolution-form">
                          <h3>Submit Complaint Resolution</h3>

                          <p>
                            Describe the work completed and upload
                            a photo showing the repaired issue.
                          </p>

                          <textarea
                            value={
                              resolutionForms[issue._id]?.note || ''
                            }
                            onChange={(e) =>
                              setResolutionForms((previous) => ({
                                ...previous,
                                [issue._id]: {
                                  ...previous[issue._id],
                                  note: e.target.value,
                                },
                              }))
                            }
                            placeholder="Enter resolution details..."
                            rows={4}
                          />

                          <label>
                            Upload Repair Photo

                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) =>
                                setResolutionForms((previous) => ({
                                  ...previous,
                                  [issue._id]: {
                                    ...previous[issue._id],
                                    photo: e.target.files?.[0] || null,
                                  },
                                }))
                              }
                            />
                          </label>

                          {resolutionForms[issue._id]?.photo && (
                            <p>
                              Selected photo:{' '}
                              {resolutionForms[issue._id].photo.name}
                            </p>
                          )}

                          <button
                            className="ngo-button ngo-button-primary"
                            onClick={() =>
                              submitResolution(issue._id)
                            }
                            disabled={
                              submittingResolutionId === issue._id
                            }
                          >
                            {submittingResolutionId === issue._id
                              ? 'Submitting...'
                              : 'Submit Resolution for Verification'}
                          </button>
                        </div>
                      )}

                      {/* PENDING VERIFICATION */}
                      {issue.status === 'Pending Verification' && (
                        <div className="ngo-resolution-form">
                          <h3>Resolution Submitted</h3>

                          <p>
                            <Clock3 size={16} />
                            Awaiting verification by the citizen
                            or administrator.
                          </p>

                          <p>
                            <strong>Resolution Note:</strong>
                            <br />
                            {issue.ngoResolutionNote}
                          </p>

                          {issue.ngoResolutionImageUrl && (
                            <a
                              href={issue.ngoResolutionImageUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              View Repair Photo
                            </a>
                          )}
                        </div>
                      )}

                      {/* RESOLVED */}
                      {issue.status === 'Resolved' && (
                        <div className="ngo-resolution-form">
                          <h3>
                            <CheckCircle2 size={18} />
                            Complaint Resolved
                          </h3>

                          <p>
                            This complaint has been verified
                            and marked as resolved.
                          </p>
                        </div>
                      )}
                    </article>
                  ))
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default NgoDashboard;
