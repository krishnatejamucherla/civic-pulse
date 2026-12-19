
import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock3,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  X,
  Building2,
  Check,
} from 'lucide-react';
import './DepartmentDashboard.css';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const API = `${API_BASE}/api/issues`;
const ADMIN_API = `${API_BASE}/api/admin`;
const NGO_STATUSES = ['Pending Approval', 'Approved', 'Rejected'];


const STATUSES = ['Reported', 'In Progress', 'Resolved'];
const FILTER_STATUSES = [
  'All',
  'Reported',
  'In Progress',
  'Resolved',
  'Rejected',
];

const NAV_ITEMS = [
  { label: 'Overview', filter: 'All', icon: LayoutDashboard },
  { label: 'Reported', filter: 'Reported', icon: AlertCircle },
  { label: 'In Progress', filter: 'In Progress', icon: Clock3 },
  { label: 'Resolved', filter: 'Resolved', icon: CheckCircle2 },
  { label: 'Rejected', filter: 'Rejected', icon: X },
];


function DepartmentDashboard({ token, user, onLogout }) {
const [issues, setIssues] = useState([]);
const [ngoIssues, setNgoIssues] = useState([]);
const [ngoIssuesLoading, setNgoIssuesLoading] = useState(false);
const [ngoIssuesError, setNgoIssuesError] = useState('');  const [filter, setFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [notes, setNotes] = useState({});
  const [pendingStatus, setPendingStatus] = useState({});
  const [repairPhotos, setRepairPhotos] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
    const [activeSection, setActiveSection] = useState('complaints');
  const [ngoApplications, setNgoApplications] = useState([]);
  const [ngoStatusFilter, setNgoStatusFilter] = useState('Pending Approval');
  const [ngoLoading, setNgoLoading] = useState(false);
  const [ngoError, setNgoError] = useState('');
  const [ngoMessage, setNgoMessage] = useState('');
  const [processingNgoId, setProcessingNgoId] = useState(null);
  const isAdmin = user?.role === 'admin';

 
const loadIssues = useCallback(async (showRefresh = false) => {
  if (showRefresh) setRefreshing(true);
  else setLoading(true);

  setNgoIssuesLoading(true);

  try {
    setError('');
    setNgoIssuesError('');

    const headers = {
      Authorization: `Bearer ${token}`,
    };

    const [departmentResponse, ngoResponse] = await Promise.allSettled([
      axios.get(`${API}/department`, { headers }),
      axios.get(`${API}/ngo-assigned`, { headers }),
    ]);

    if (departmentResponse.status === 'fulfilled') {
      setIssues(
        Array.isArray(departmentResponse.value.data)
          ? departmentResponse.value.data
          : []
      );
    } else {
      throw departmentResponse.reason;
    }

    if (ngoResponse.status === 'fulfilled') {
      setNgoIssues(
        Array.isArray(ngoResponse.value.data)
          ? ngoResponse.value.data
          : []
      );
    } else {
      setNgoIssuesError(
        ngoResponse.reason.response?.data?.error ||
          'Unable to load NGO-assigned complaints.'
      );
    }
  } catch (err) {
    setError(
      err.response?.data?.error ||
        'Unable to load complaints. Please try again.'
    );
  } finally {
    setLoading(false);
    setRefreshing(false);
    setNgoIssuesLoading(false);
  }
}, [token]);

    const loadNgoApplications = useCallback(async () => {
    if (!isAdmin) return;

    setNgoLoading(true);
    setNgoError('');

    try {
      const response = await axios.get(`${ADMIN_API}/ngos`, {
        params: { status: ngoStatusFilter },
        headers: { Authorization: `Bearer ${token}` },
      });

      setNgoApplications(Array.isArray(response.data) ? response.data : []);
    } catch (err) {
      setNgoError(
        err.response?.data?.error ||
          'Unable to load NGO applications.'
      );
    } finally {
      setNgoLoading(false);
    }
  }, [isAdmin, ngoStatusFilter, token]);

  useEffect(() => {
    if (activeSection === 'ngos' && isAdmin) {
      loadNgoApplications();
    }
  }, [activeSection, isAdmin, loadNgoApplications]);

  const reviewNgoApplication = async (ngo, status) => {
    if (!isAdmin || !['Approved', 'Rejected'].includes(status)) return;

    const confirmed = window.confirm(
      `${status} the application from ${ngo.organizationName || ngo.name}?`
    );

    if (!confirmed) return;

    setProcessingNgoId(ngo._id);
    setNgoError('');
    setNgoMessage('');

    try {
      const response = await axios.patch(
        `${ADMIN_API}/ngos/${ngo._id}/approval`,
        { status },
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      setNgoMessage(
        response.data?.message || `Application ${status.toLowerCase()}.`
      );

      await loadNgoApplications();
    } catch (err) {
      setNgoError(
        err.response?.data?.error ||
          'Unable to update the NGO application.'
      );
    } finally {
      setProcessingNgoId(null);
    }
  };

  useEffect(() => {
    loadIssues();
  }, [loadIssues]);

  
const counts = useMemo(() => ({
  All: issues.length,
  Reported: issues.filter((i) => i.status === 'Reported').length,
  'In Progress': issues.filter((i) => i.status === 'In Progress').length,
  Resolved: issues.filter((i) => i.status === 'Resolved').length,
  Rejected: issues.filter((i) => i.status === 'Rejected').length,
}), [issues]);


  const criticalCount = issues.filter(
    (issue) => issue.severity === 'Critical'
  ).length;

  const visibleIssues = useMemo(() => {
    const term = search.trim().toLowerCase();

    return issues.filter((issue) => {
      const matchesStatus =
        filter === 'All' || issue.status === filter;

      const matchesSearch = !term || [
        issue.title,
        issue.description,
        issue.category,
        issue.department,
        issue.location?.address,
        issue.reportedBy?.name,
      ].some((value) => String(value || '').toLowerCase().includes(term));

      return matchesStatus && matchesSearch;
    });
  }, [issues, filter, search]);


const updateStatus = async (issue) => {
  const status = pendingStatus[issue._id] ?? issue.status;
  const note = (notes[issue._id] || '').trim();
  const repairPhoto = repairPhotos[issue._id];

  if (!STATUSES.includes(status)) return;

  if (status === 'Resolved') {
    if (!note) {
      setError('Please enter a resolution note before resolving the complaint.');
      return;
    }

    if (!repairPhoto) {
      setError('Please upload an after-repair photo before resolving the complaint.');
      return;
    }

    const confirmed = window.confirm(
      'Mark this complaint as resolved with the uploaded repair photo?'
    );

    if (!confirmed) return;
  }

  setSavingId(issue._id);
  setError('');

  try {
    const formData = new FormData();
    formData.append('status', status);
    formData.append('note', note);

    if (repairPhoto) {
      formData.append('repairImage', repairPhoto);
    }

    await axios.patch(
      `${API}/${issue._id}/status`,
      formData,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    await loadIssues(true);

    setNotes((previous) => ({
      ...previous,
      [issue._id]: '',
    }));

    setRepairPhotos((previous) => ({
      ...previous,
      [issue._id]: null,
    }));

    setPendingStatus((previous) => {
      const next = { ...previous };
      delete next[issue._id];
      return next;
    });
  } catch (err) {
    setError(
      err.response?.data?.error ||
        'Unable to update complaint status.'
    );
  } finally {
    setSavingId(null);
  }
};


  const selectFilter = (nextFilter) => {
    setFilter(nextFilter);
    setSidebarOpen(false);
  };

  const formatDate = (date) => {
    if (!date) return 'Date unavailable';

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) return 'Date unavailable';

    return parsed.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const getInitials = (name) => {
    return (name || 'Staff')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('');
  };

  return (
    <div className="cp-dashboard">
      {sidebarOpen && (
        <button
          className="cp-sidebar-overlay"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`cp-sidebar ${sidebarOpen ? 'cp-sidebar-open' : ''}`}>
        <a className="cp-brand" href="#dashboard" onClick={() => selectFilter('All')}>
          <span className="cp-brand-mark">
            <ShieldCheck size={25} strokeWidth={2.3} />
          </span>
          <span className="cp-brand-copy">
            <strong>CivicPulse</strong>
            <small>CIVIC OPERATIONS</small>
          </span>
          <button
            className="cp-mobile-close"
            aria-label="Close sidebar"
            onClick={(event) => {
              event.preventDefault();
              setSidebarOpen(false);
            }}
          >
            <X size={19} />
          </button>
        </a>

        <div className="cp-workspace-label">WORKSPACE</div>

        <nav className="cp-navigation" aria-label="Dashboard navigation">
          {NAV_ITEMS.map(({ label, filter: itemFilter, icon: Icon }) => (
            <button
              key={label}
              className={`cp-nav-item ${filter === itemFilter ? 'active' : ''}`}
                      onClick={() => {
                      setActiveSection('complaints');
                      selectFilter(itemFilter);
                    }}
            >
              <Icon size={19} />
              <span>{label}</span>
              <span className="cp-nav-count">{counts[itemFilter]}</span>
            </button>
          ))}
        </nav>
          <button
  className={`cp-nav-item ${
    activeSection === 'ngo-complaints' ? 'active' : ''
  }`}
  onClick={() => {
    setActiveSection('ngo-complaints');
    setSidebarOpen(false);
  }}
>
  <Users size={19} />
  <span>NGO Complaints</span>
  <span className="cp-nav-count">{ngoIssues.length}</span>
</button>
          {isAdmin && (
            <button
              className={`cp-nav-item ${activeSection === 'ngos' ? 'active' : ''}`}
              onClick={() => {
                setActiveSection('ngos');
                setSidebarOpen(false);
              }}
            >
              <Building2 size={19} />
              <span>NGO Applications</span>
            </button>
          )}
        <div className="cp-sidebar-divider" />

        <div className="cp-workspace-label">YOUR ACCESS</div>

        <div className="cp-access-card">
          <span className="cp-access-icon">
            {isAdmin ? <Users size={18} /> : <ShieldCheck size={18} />}
          </span>
          <div>
            <strong>{isAdmin ? 'Administrator' : 'Department staff'}</strong>
            <span>{isAdmin ? 'All departments' : user?.department || 'Department not assigned'}</span>
          </div>
        </div>

        <div className="cp-sidebar-bottom">
          <div className="cp-sidebar-status">
            <span className="cp-live-dot" />
            <span>Dashboard connected</span>
          </div>
          <button className="cp-logout-button" onClick={onLogout}>
            <LogOut size={18} />
            <span>Log out</span>
          </button>
          <div className="cp-sidebar-footer">CivicPulse · Operations Portal</div>
        </div>
      </aside>

      <div className="cp-main">
        <header className="cp-topbar">
          <div className="cp-topbar-left">
            <button
              className="cp-icon-button cp-mobile-menu"
              aria-label="Open navigation"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={21} />
            </button>
            <div className="cp-breadcrumb">
              <span>Workspace</span>
              <span className="cp-breadcrumb-separator">/</span>
              <strong>
                {filter === 'All' ? 'Overview' : filter}
              </strong>
            </div>
          </div>

          <div className="cp-topbar-right">
            <span className="cp-topbar-date">
              <Activity size={16} />
              Live operations
            </span>
            <div className="cp-topbar-divider" />
            <div className="cp-profile">
              <span className="cp-avatar">{getInitials(user?.name)}</span>
              <span className="cp-profile-copy">
                <strong>{user?.name || 'Staff member'}</strong>
                <small>{isAdmin ? 'Administrator' : 'Department staff'}</small>
              </span>
              <ChevronDown size={16} className="cp-profile-chevron" />
            </div>
          </div>
        </header>

            <main
              className={`cp-content ${activeSection === 'ngos' ? 'cp-ngo-mode' : ''}`}
              id="dashboard"
            >
            {activeSection === 'ngos' && isAdmin && (
                <section className="cp-ngo-applications-section">
                  <div className="cp-page-heading">
                    <div>
                      <div className="cp-eyebrow">ADMINISTRATION</div>
                      <h1>NGO Applications</h1>
                      <p>Review organizations requesting access to CivicPulse.</p>
                    </div>
                    <button
                      className="cp-button cp-button-secondary"
                      onClick={loadNgoApplications}
                      disabled={ngoLoading}
                    >
                      <RefreshCw size={16} className={ngoLoading ? 'cp-spin' : ''} />
                      {ngoLoading ? 'Refreshing...' : 'Refresh applications'}
                    </button>
                  </div>

                  <div className="cp-ngo-filter-tabs">
                    {NGO_STATUSES.map((status) => (
                      <button
                        key={status}
                        className={ngoStatusFilter === status ? 'active' : ''}
                        onClick={() => setNgoStatusFilter(status)}
                      >
                        {status}
                      </button>
                    ))}
                  </div>

                  {ngoMessage && (
                    <div className="cp-ngo-message" role="status">
                      <Check size={18} />
                      {ngoMessage}
                    </div>
                  )}

                  {ngoError && (
                    <div className="cp-error-banner" role="alert">
                      <AlertCircle size={19} />
                      <span>{ngoError}</span>
                      <button onClick={loadNgoApplications}>Try again</button>
                    </div>
                  )}

                  {ngoLoading ? (
                    <div className="cp-state-panel">
                      <span className="cp-loading-spinner" />
                      <strong>Loading applications</strong>
                      <p>Retrieving NGO applications...</p>
                    </div>
                  ) : ngoApplications.length === 0 ? (
                    <div className="cp-state-panel">
                      <span className="cp-empty-icon">
                        <Building2 size={25} />
                      </span>
                      <strong>No {ngoStatusFilter.toLowerCase()} applications</strong>
                      <p>Applications with this status will appear here.</p>
                    </div>
                  ) : (
                    <div className="cp-ngo-list">
                      {ngoApplications.map((ngo) => (
                        <article className="cp-ngo-card" key={ngo._id}>
                          <div className="cp-ngo-card-heading">
                            <span className="cp-ngo-icon">
                              <Building2 size={22} />
                            </span>
                            <div>
                              <h2>{ngo.organizationName || 'Unnamed organization'}</h2>
                              <p>{ngo.name || 'Contact name unavailable'}</p>
                            </div>
                            <span
                              className={`cp-ngo-status cp-ngo-status-${(
                                ngo.ngoApprovalStatus || 'Pending Approval'
                              ).toLowerCase().replace(/\s+/g, '-')}`}
                            >
                              {ngo.ngoApprovalStatus || 'Pending Approval'}
                            </span>
                          </div>

                          <div className="cp-ngo-details">
                            <div>
                              <strong>Email</strong>
                              <span>{ngo.email || 'Not provided'}</span>
                            </div>
                            <div>
                              <strong>Service areas</strong>
                              <span>
                                {Array.isArray(ngo.serviceAreas) && ngo.serviceAreas.length
                                  ? ngo.serviceAreas.join(', ')
                                  : 'None specified'}
                              </span>
                            </div>
                            <div>
                              <strong>Supported categories</strong>
                              <span>
                                {Array.isArray(ngo.supportedCategories) &&
                                ngo.supportedCategories.length
                                  ? ngo.supportedCategories.join(', ')
                                  : 'None specified'}
                              </span>
                            </div>
                            <div>
                              <strong>Application date</strong>
                              <span>{formatDate(ngo.createdAt)}</span>
                            </div>
                          </div>

                          {ngo.ngoApprovalStatus === 'Pending Approval' && (
                            <div className="cp-ngo-actions">
                              <button
                                className="cp-button cp-button-primary"
                                disabled={processingNgoId === ngo._id}
                                onClick={() => reviewNgoApplication(ngo, 'Approved')}
                              >
                                <Check size={16} />
                                {processingNgoId === ngo._id ? 'Processing...' : 'Approve'}
                              </button>
                              <button
                                className="cp-button cp-button-secondary"
                                disabled={processingNgoId === ngo._id}
                                onClick={() => reviewNgoApplication(ngo, 'Rejected')}
                              >
                                <X size={16} />
                                Reject
                              </button>
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}
              
         {activeSection === 'complaints' && (
  <section className="cp-page-heading">
    <div>
      <div className="cp-eyebrow">CIVIC OPERATIONS CENTER</div>
      <h1>{filter === 'All' ? 'Dashboard overview' : `${filter} complaints`}</h1>
      <p>
        Monitor community issues, coordinate action, and track resolution.
      </p>
    </div>
    <button
      className="cp-button cp-button-secondary"
      onClick={() => loadIssues(true)}
      disabled={refreshing}
    >
      <RefreshCw size={16} className={refreshing ? 'cp-spin' : ''} />
      {refreshing ? 'Refreshing' : 'Refresh data'}
    </button>
  </section>
)}

          {error && (
            <div className="cp-error-banner" role="alert">
              <AlertCircle size={19} />
              <span>{error}</span>
              <button onClick={() => loadIssues(true)}>Try again</button>
            </div>
          )}

          <section className="cp-stat-grid" aria-label="Complaint statistics">
            <button
              className={`cp-stat-card ${filter === 'All' ? 'cp-stat-selected' : ''}`}
              onClick={() => selectFilter('All')}
            >
              <div className="cp-stat-top">
                <span>Total complaints</span>
                <span className="cp-stat-icon cp-icon-blue">
                  <ClipboardList size={20} />
                </span>
              </div>
              <div className="cp-stat-number">{loading ? '—' : counts.All}</div>
              <div className="cp-stat-foot">
                <span className="cp-stat-foot-muted">All recorded issues</span>
              </div>
            </button>

            <button
              className={`cp-stat-card ${filter === 'Reported' ? 'cp-stat-selected' : ''}`}
              onClick={() => selectFilter('Reported')}
            >
              <div className="cp-stat-top">
                <span>Awaiting action</span>
                <span className="cp-stat-icon cp-icon-amber">
                  <AlertCircle size={20} />
                </span>
              </div>
              <div className="cp-stat-number">{loading ? '—' : counts.Reported}</div>
              <div className="cp-stat-foot">
                <span className="cp-stat-foot-muted">Reported complaints</span>
              </div>
            </button>

            <button
              className={`cp-stat-card ${filter === 'In Progress' ? 'cp-stat-selected' : ''}`}
              onClick={() => selectFilter('In Progress')}
            >
              <div className="cp-stat-top">
                <span>In progress</span>
                <span className="cp-stat-icon cp-icon-violet">
                  <Clock3 size={20} />
                </span>
              </div>
              <div className="cp-stat-number">{loading ? '—' : counts['In Progress']}</div>
              <div className="cp-stat-foot">
                <span className="cp-stat-foot-muted">Currently being handled</span>
              </div>
            </button>

            <button
              className={`cp-stat-card ${filter === 'Resolved' ? 'cp-stat-selected' : ''}`}
              onClick={() => selectFilter('Resolved')}
            >
              <div className="cp-stat-top">
                <span>Resolved</span>
                <span className="cp-stat-icon cp-icon-green">
                  <CheckCircle2 size={20} />
                </span>
              </div>
              <div className="cp-stat-number">{loading ? '—' : counts.Resolved}</div>
              <div className="cp-stat-foot">
                <span className="cp-stat-foot-muted">Completed complaints</span>
              </div>
            </button>
          </section>

<section className="cp-complaint-graph">
  <div className="cp-graph-heading">
    <div>
      <h2>Complaint Overview</h2>
      <p>Current complaint status distribution</p>
    </div>
  </div>

  <div className="cp-graph-bars">
    {[
      { label: 'Reported', value: counts.Reported, color: '#64748b' },
      { label: 'In Progress', value: counts['In Progress'], color: '#d97706' },
      { label: 'Resolved', value: counts.Resolved, color: '#15803d' },
      { label: 'Rejected', value: counts.Rejected, color: '#dc2626' },
    ].map((item) => {
      const maxValue = Math.max(
        counts.Reported,
        counts['In Progress'],
        counts.Resolved,
        counts.Rejected || 0,
        1
      );

      return (
        <div className="cp-graph-row" key={item.label}>
          <div className="cp-graph-label">
            <span>{item.label}</span>
            <strong>{loading ? '—' : item.value}</strong>
          </div>

          <div className="cp-graph-track">
            <div
              className="cp-graph-fill"
              style={{
                width: `${loading ? 0 : (item.value / maxValue) * 100}%`,
                background: item.color,
              }}
            />
          </div>
        </div>
      );
    })}
  </div>
</section>

          {criticalCount > 0 && (
            <div className="cp-priority-banner">
              <span className="cp-priority-icon">
                <AlertCircle size={20} />
              </span>
              <div>
                <strong>{criticalCount} critical {criticalCount === 1 ? 'complaint needs' : 'complaints need'} attention</strong>
                <p>Review critical-severity issues and prioritize appropriate action.</p>
              </div>
              <ArrowUpRight size={19} className="cp-priority-arrow" />
            </div>
          )}

          <section className="cp-complaints-section">
            <div className="cp-section-heading">
              <div>
                <h2>Complaint management</h2>
                <p>Review issue details and update their progress.</p>
              </div>
              <div className="cp-section-total">
                {visibleIssues.length} {visibleIssues.length === 1 ? 'record' : 'records'}
              </div>
            </div>

            <div className="cp-table-toolbar">
              <div className="cp-search-box">
                <Search size={18} />
                <input
                  type="search"
                  placeholder="Search complaints, location..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label="Search complaints"
                />
                {search && (
                  <button aria-label="Clear search" onClick={() => setSearch('')}>
                    <X size={16} />
                  </button>
                )}
              </div>

              <div className="cp-filter-tabs">
{FILTER_STATUSES.map((status) => (                  <button
                    key={status}
                    className={filter === status ? 'active' : ''}
                    onClick={() => selectFilter(status)}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="cp-state-panel">
                <span className="cp-loading-spinner" />
                <strong>Loading complaints</strong>
                <p>Retrieving the latest records...</p>
              </div>
            ) : visibleIssues.length === 0 ? (
              <div className="cp-state-panel">
                <span className="cp-empty-icon"><ClipboardList size={25} /></span>
                <strong>{search ? 'No matching complaints' : 'No complaints here yet'}</strong>
                <p>
                  {search
                    ? 'Try another search term or clear your search.'
                    : 'Complaints matching this status will appear here.'}
                </p>
                {search && (
                  <button className="cp-button cp-button-secondary" onClick={() => setSearch('')}>
                    Clear search
                  </button>
                )}
              </div>
            ) : (
              <div className="cp-complaint-list">
                {visibleIssues.map((issue) => (
                 <article className="cp-complaint-card" key={issue._id}>
  <div className="cp-complaint-main">
    <div className="cp-complaint-heading">
      <div className="cp-complaint-title-group">
        <span className="cp-complaint-id">
          COMPLAINT · {String(issue._id).slice(-8).toUpperCase()}
        </span>

        <h3>{issue.title || issue.category || 'Civic complaint'}</h3>

        <span className="cp-complaint-date">
          Submitted {formatDate(issue.createdAt)}
        </span>
      </div>

      <span className={`cp-status-badge cp-status-${(issue.status || 'Reported').toLowerCase().replace(/\s+/g, '-')}`}>
        <span />
        {issue.status || 'Reported'}
      </span>
    </div>

    <p className="cp-complaint-description">
      {issue.description || 'No description provided.'}
    </p>

    <div className="cp-complaint-meta">
      <span>
        <MapPin size={15} />
        {issue.location?.address || 'Location not provided'}
      </span>

      <span>
        <ClipboardList size={15} />
        {issue.category || 'Uncategorized'}
      </span>

      <span>
        <Clock3 size={15} />
        {formatDate(issue.createdAt)}
      </span>
    </div>

    <div className="cp-complaint-tags">
      <span className={`cp-severity cp-severity-${(issue.severity || 'Medium').toLowerCase()}`}>
        {issue.severity || 'Medium'} Priority
      </span>

      <span className="cp-department-tag">
        {issue.department || 'General Department'}
      </span>

      {issue.imageVerificationStatus && (
        <span className="cp-verification-tag">
          AI Verification · {issue.imageVerificationStatus}
        </span>
      )}
    </div>

    {issue.status === 'Rejected' && (
      <div className="cp-rejection-notice">
        <AlertCircle size={18} />
        <div>
          <strong>Complaint Rejected</strong>
          <p>This complaint has been marked as rejected.</p>
        </div>
      </div>
    )}

    {issue.imageUrl && (
      <a
        className="cp-image-link"
        href={issue.imageUrl}
        target="_blank"
        rel="noreferrer"
      >
        View complaint photo <ArrowUpRight size={14} />
      </a>
    )}

    {issue.location?.coordinates?.length >= 2 && (
      <a
        className="cp-image-link"
        href={`https://www.google.com/maps?q=${issue.location.coordinates[0]},${issue.location.coordinates[1]}`}
        target="_blank"
        rel="noreferrer"
      >
        <MapPin size={15} />
        View complaint location
        <ArrowUpRight size={14} />
      </a>
    )}

    {issue.reportedBy && (
      <p className="cp-reporter">
        Reported by <strong>{issue.reportedBy.name || 'Citizen'}</strong>
      </p>
    )}
  </div>

  {issue.status !== 'Rejected' && (
    <div className="cp-update-panel">
      <div className="cp-update-panel-heading">
        <strong>Manage complaint</strong>
        <span>Update progress</span>
      </div>

      <label htmlFor={`status-${issue._id}`}>
        Complaint status
      </label>

      <select
        id={`status-${issue._id}`}
        value={pendingStatus[issue._id] ?? issue.status}
        onChange={(event) =>
          setPendingStatus((previous) => ({
            ...previous,
            [issue._id]: event.target.value,
          }))
        }
      >
        {STATUSES.map((status) => (
          <option key={status} value={status}>
            {status}
          </option>
        ))}
      </select>

      <label htmlFor={`note-${issue._id}`}>
        Progress / resolution note
      </label>

      <textarea
        id={`note-${issue._id}`}
        rows={3}
        maxLength={500}
        placeholder="Describe the action taken..."
        value={notes[issue._id] || ''}
        onChange={(event) =>
          setNotes((previous) => ({
            ...previous,
            [issue._id]: event.target.value,
          }))
        }
      />

      {(pendingStatus[issue._id] ?? issue.status) === 'Resolved' && (
        <div className="cp-repair-upload">
          <label htmlFor={`repair-photo-${issue._id}`}>
            After-repair photo (required)
          </label>

          <input
            id={`repair-photo-${issue._id}`}
            type="file"
            accept="image/*"
            onChange={(event) => {
              const file = event.target.files?.[0] || null;

              setRepairPhotos((previous) => ({
                ...previous,
                [issue._id]: file,
              }));
            }}
          />

          {repairPhotos[issue._id] && (
            <small>
              Selected: {repairPhotos[issue._id].name}
            </small>
          )}
        </div>
      )}

      <button
        className="cp-button cp-button-primary cp-update-button"
        disabled={
          savingId === issue._id ||
          (pendingStatus[issue._id] ?? issue.status) === issue.status
        }
        onClick={() => updateStatus(issue)}
      >
        {savingId === issue._id ? 'Saving...' : 'Save changes'}
      </button>
    </div>
  )}
</article>
                ))}
              </div>
            )}

            {!loading && visibleIssues.length > 0 && (
              <div className="cp-list-footer">
                Showing {visibleIssues.length} of {issues.length} complaints
                <span>Updated when you refresh</span>
              </div>
            )}
          </section>

             {activeSection === 'ngo-complaints' && (
  <section className="cp-ngo-applications-section">
    <div className="cp-page-heading">
      <div>
        <div className="cp-eyebrow">NGO OPERATIONS</div>
        <h1>NGO-Assigned Complaints</h1>
        <p>Monitor complaints assigned to registered NGOs.</p>
      </div>
      <button
        className="cp-button cp-button-secondary"
        onClick={() => loadIssues(true)}
        disabled={ngoIssuesLoading}
      >
        <RefreshCw size={16} />
        {ngoIssuesLoading ? 'Refreshing...' : 'Refresh'}
      </button>
    </div>

    {ngoIssuesError && (
      <div className="cp-error-banner">
        <AlertCircle size={18} />
        <span>{ngoIssuesError}</span>
      </div>
    )}

    {ngoIssuesLoading ? (
      <div className="cp-state-panel">Loading NGO complaints...</div>
    ) : ngoIssues.length === 0 ? (
      <div className="cp-state-panel">No NGO-assigned complaints found.</div>
    ) : (
      <div className="cp-complaint-list">
        {ngoIssues.map((issue) => (
          <article className="cp-complaint-card" key={issue._id}>
            <div className="cp-complaint-main">
              <h3>{issue.title || issue.category || 'Civic complaint'}</h3>
              <p className="cp-complaint-description">
                {issue.description || 'No description provided.'}
              </p>
              <div className="cp-complaint-meta">
                <span>
                  <MapPin size={15} />
                  {issue.location?.address || 'Location unavailable'}
                </span>
                <span>
                  <ClipboardList size={15} />
                  {issue.category || 'Uncategorized'}
                </span>
              </div>
              <p className="cp-reporter">
                Status: <strong>{issue.status}</strong>
              </p>
              <p className="cp-reporter">
                Assigned NGO: <strong>{issue.assignedNgo?.name || 'Unknown NGO'}</strong>
              </p>
              {issue.ngoResolutionNote && (
                <p className="cp-reporter">
                  Resolution note: {issue.ngoResolutionNote}
                </p>
              )}
              {issue.ngoResolutionImageUrl && (
                <a href={issue.ngoResolutionImageUrl} target="_blank" rel="noreferrer">
                  View NGO repair photo
                </a>
              )}
            </div>
          </article>
        ))}
      </div>
    )}
  </section>
)}

          <footer className="cp-page-footer">
           
            <span>© {new Date().getFullYear()} CivicPulse</span>
            <span>Secure · Transparent · Community-driven</span>
          </footer>
        </main>
      </div>
    </div>
  );
}

export default DepartmentDashboard;
