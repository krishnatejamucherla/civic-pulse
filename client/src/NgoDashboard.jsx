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
} from 'lucide-react';
import './NgoDashboard.css';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const API = `${API_BASE}/api/ngo`;

function NgoDashboard({ token, user, onLogout }) {
  const [issues, setIssues] = useState([]);
  const [interests, setInterests] = useState([]);
  const [activeTab, setActiveTab] = useState('complaints');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [savingId, setSavingId] = useState(null);

  const approvalStatus = user?.ngoApprovalStatus || 'Pending Approval';
  const approved = approvalStatus === 'Approved';

  const loadData = useCallback(async () => {
    if (!approved) return;

    setLoading(true);
    setError('');

    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [issueResponse, interestResponse] = await Promise.all([
        axios.get(`${API}/issues`, { headers }),
        axios.get(`${API}/interests`, { headers }),
      ]);

      setIssues(Array.isArray(issueResponse.data) ? issueResponse.data : []);
      setInterests(
        Array.isArray(interestResponse.data) ? interestResponse.data : []
      );
    } catch (err) {
      setError(
        err.response?.data?.error ||
          'Unable to load NGO data. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }, [approved, token]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const expressInterest = async (issueId) => {
    setSavingId(issueId);
    setError('');
    setMessage('');

    try {
      const response = await axios.post(
        `${API}/issues/${issueId}/interest`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );

      setMessage(response.data.message || 'Interest submitted successfully.');
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.error ||
          'Could not submit your interest. Please try again.'
      );
    } finally {
      setSavingId(null);
    }
  };

  const interestedIssueIds = new Set(
    interests
      .filter((item) => item.status === 'Interested' && item.issue?._id)
      .map((item) => item.issue._id)
  );

  return (
    <div className="ngo-dashboard">
      <header className="ngo-header">
        <div className="ngo-brand">
          <span className="ngo-brand-icon"><ShieldCheck size={24} /></span>
          <div>
            <strong>CivicPulse</strong>
            <small>NGO COMMUNITY PORTAL</small>
          </div>
        </div>

        <div className="ngo-header-actions">
          <span className={`ngo-status ngo-status-${approvalStatus === 'Approved' ? 'approved' : approvalStatus === 'Rejected' ? 'rejected' : 'pending'}`}>
            {approvalStatus}
          </span>
          <button className="ngo-button ngo-button-light" onClick={onLogout}>
            <LogOut size={16} /> Log out
          </button>
        </div>
      </header>

      <main className="ngo-main">
        <section className="ngo-welcome">
          <div>
            <p className="ngo-eyebrow">COMMUNITY PARTNERSHIP</p>
            <h1>{user?.organizationName || 'NGO Dashboard'}</h1>
            <p>
              Welcome, {user?.name}. Help your community by connecting with
              relevant civic complaints.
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
                <strong>{user?.organizationName || 'Not provided'}</strong>
              </div>
              <div>
                <span>Contact person</span>
                <strong>{user?.name || 'Not provided'}</strong>
              </div>
              <div>
                <span>Email</span>
                <strong>{user?.email || 'Not provided'}</strong>
              </div>
            </div>
          </section>
        ) : (
          <>
            <section className="ngo-stat-grid">
              <article className="ngo-stat-card">
                <span>Matching complaints</span>
                <strong>{issues.length}</strong>
                <small>Unresolved issues in your service areas</small>
              </article>
              <article className="ngo-stat-card">
                <span>Your interests</span>
                <strong>{interests.filter((item) => item.status === 'Interested').length}</strong>
                <small>Complaints you have expressed interest in</small>
              </article>
              <article className="ngo-stat-card">
                <span>Account status</span>
                <strong className="ngo-approved-text">Approved</strong>
                <small>Your NGO access is active</small>
              </article>
            </section>

            <nav className="ngo-tabs">
              <button
                className={activeTab === 'complaints' ? 'active' : ''}
                onClick={() => setActiveTab('complaints')}
              >
                <AlertCircle size={17} /> Matching complaints
              </button>
              <button
                className={activeTab === 'interests' ? 'active' : ''}
                onClick={() => setActiveTab('interests')}
              >
                <HandHeart size={17} /> My interests
              </button>
            </nav>

            {error && <div className="ngo-message ngo-error">{error}</div>}
            {message && <div className="ngo-message ngo-success">{message}</div>}

            {loading ? (
              <div className="ngo-empty">Loading complaints...</div>
            ) : activeTab === 'complaints' ? (
              <section className="ngo-issue-list">
                {issues.length === 0 ? (
                  <div className="ngo-empty">
                    <CheckCircle2 size={30} />
                    <h3>No matching complaints found</h3>
                    <p>
                      No unresolved complaints currently match your supported
                      categories and service areas.
                    </p>
                  </div>
                ) : (
                  issues.map((issue) => (
                    <article className="ngo-issue-card" key={issue._id}>
                      <div className="ngo-issue-top">
                        <span className="ngo-category">{issue.category}</span>
                        <span className={`ngo-severity ngo-severity-${String(issue.severity || 'Medium').toLowerCase()}`}>
                          {issue.severity || 'Medium'}
                        </span>
                      </div>
                      <h3>{issue.title || issue.category || 'Civic complaint'}</h3>
                      <p>{issue.description || 'No description provided.'}</p>
                      <div className="ngo-issue-meta">
                        <span><MapPin size={15} /> {issue.location?.address || 'Location not provided'}</span>
                        <span>Status: {issue.status}</span>
                        <span>Reported: {issue.createdAt ? new Date(issue.createdAt).toLocaleDateString() : 'Unknown'}</span>
                      </div>
                      <div className="ngo-issue-footer">
                        <span>Department: {issue.department || 'Not assigned'}</span>
                        <button
                          className="ngo-button ngo-button-primary"
                          disabled={savingId === issue._id || interestedIssueIds.has(issue._id)}
                          onClick={() => expressInterest(issue._id)}
                        >
                          <HandHeart size={16} />
                          {savingId === issue._id
                            ? 'Submitting...'
                            : interestedIssueIds.has(issue._id)
                              ? 'Interest submitted'
                              : 'Express interest'}
                        </button>
                      </div>
                    </article>
                  ))
                )}
              </section>
            ) : (
              <section className="ngo-issue-list">
                {interests.length === 0 ? (
                  <div className="ngo-empty">
                    <HandHeart size={30} />
                    <h3>No interests submitted yet</h3>
                    <p>Browse matching complaints and express interest in helping.</p>
                  </div>
                ) : (
                  interests.map((item) => (
                    <article className="ngo-issue-card" key={item._id}>
                      <div className="ngo-issue-top">
                        <span className="ngo-category">
                          {item.issue?.category || 'Complaint'}
                        </span>
                        <span className="ngo-status ngo-status-approved">
                          {item.status}
                        </span>
                      </div>
                      <h3>{item.issue?.title || 'Complaint details unavailable'}</h3>
                      <p>{item.issue?.description || 'No description available.'}</p>
                      <div className="ngo-issue-meta">
                        <span><MapPin size={15} /> {item.issue?.location?.address || 'Location not available'}</span>
                        <span>Complaint status: {item.issue?.status || 'Unavailable'}</span>
                        <span>Interest date: {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : 'Unknown'}</span>
                      </div>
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
