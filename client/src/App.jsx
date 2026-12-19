import DepartmentDashboard from './DepartmentDashboard';
import HeroTitle from './HeroTitle';
import NgoDashboard from './NgoDashboard';
import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import L from 'leaflet';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import {
  ShieldCheck,
  PlusCircle,
  MapPin,
  TrendingUp,
  Camera,
  Crosshair,
  UploadCloud,
  Bell,
} from 'lucide-react';

import './App.css';
const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';
// Fix standard Leaflet marker display
delete L.Icon.Default.prototype._getIconUrl;

L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl:
    'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl:
    'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Fallback map location only.
// It is NOT automatically submitted as the issue location.
const defaultCoords = [16.94494, 77.87103];
/* -------------------------------------------------
   Recenter map whenever selected location changes
-------------------------------------------------- */
function RecenterMap({ position }) {
  const map = useMap();

  useEffect(() => {
    if (position) {
      map.flyTo(position, 16, {
        duration: 1,
      });
    }
  }, [position, map]);

  return null;
}

/* -------------------------------------------------
   Allow user to click anywhere on the map
-------------------------------------------------- */
function MapClickHandler({ onLocationSelect }) {
  useMapEvents({
    click(e) {
      onLocationSelect([
        e.latlng.lat,
        e.latlng.lng,
      ]);
    },
  });

  return null;
}


const createStatusMarker = (color) =>
  L.divIcon({
    className: 'status-marker',
    html: `<div style="background:${color};width:18px;height:18px;border-radius:50%;border:3px solid white;box-shadow:0 1px 5px rgba(0,0,0,0.4);"></div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });

const statusMarkerIcons = {
  Reported: createStatusMarker('#dc2626'),
  'In Progress': createStatusMarker('#f59e0b'),
  Resolved: createStatusMarker('#16a34a'),
};

const getStatusMarker = (status) =>
  statusMarkerIcons[status] || statusMarkerIcons.Reported;

function App() {
  const [issues, setIssues] = useState([]);
  const [myReports, setMyReports] = useState([]);
const [myReportsLoading, setMyReportsLoading] = useState(false);
const [myReportsError, setMyReportsError] = useState('');
const [showMyReports, setShowMyReports] = useState(false);
const [notifications, setNotifications] = useState([]);
const [unreadCount, setUnreadCount] = useState(0);
const [showNotifications, setShowNotifications] = useState(false);
const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [verificationIssueId, setVerificationIssueId] = useState(null);
  
  const [verificationProgress, setVerificationProgress] = useState(0);
  // Authentication
  const [token, setToken] = useState(
    localStorage.getItem('civicpulse_token')
  );

  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem('civicpulse_user');
    return savedUser ? JSON.parse(savedUser) : null;
  });

const [authMode, setAuthMode] = useState(() =>
  window.location.pathname === '/reset-password'
    ? 'reset-password'
    : 'login'
);

const [resetPasswordData, setResetPasswordData] = useState({
  newPassword: '',
  confirmPassword: '',
});
  const [authData, setAuthData] = useState({
  name: '',
  email: '',
  password: '',
  organizationName: '',
  city: '',
});

  const [authLoading, setAuthLoading] = useState(false);

  const [formData, setFormData] = useState({
  title: '',
  category: 'Road Damage / Potholes',
  severity: 'Medium',
  description: '',
  address: '',
  city: '',
});
  // The location selected for the incident.
  // Format for Leaflet: [latitude, longitude]
  const [selectedLocation, setSelectedLocation] = useState(null);

  const [locationStatus, setLocationStatus] =
    useState('Location not selected');

  const [locationLoading, setLocationLoading] =
    useState(false);
  const [locationAccuracy, setLocationAccuracy] = useState(null);
const locationRequestRef = useRef(false);
  const [selectedFile, setSelectedFile] =
    useState(null);

  const [filePreview, setFilePreview] =
    useState(null);

  const [loading, setLoading] =
    useState(false);
const [duplicateIssue, setDuplicateIssue] = useState(null);
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  /* -------------------------------------------------
     Fetch issues from MongoDB
  -------------------------------------------------- */
  const fetchIssues = async () => {
    try {
      const res = await axios.get(
        `${API_BASE}/api/issues`
      );

      setIssues(res.data);
    } catch (err) {
      console.error(
        'Failed to load issues:',
        err
      );
    }
  };

  const fetchMyReports = async () => {
  if (!token) {
    setMyReports([]);
    setMyReportsError('Please log in to view your reports.');
    return;
  }

  setMyReportsLoading(true);
  setMyReportsError('');

  try {
    const response = await axios.get(
      `${API_BASE}/api/issues/my-reports`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    setMyReports(response.data);
  } catch (error) {
    setMyReportsError(
      error.response?.data?.error ||
      'Unable to load your reports. Please try again.'
    );
  } finally {
    setMyReportsLoading(false);
  }
};

const fetchNotifications = async () => {
  if (!token) {
    setNotifications([]);
    setUnreadCount(0);
    return;
  }

  setNotificationsLoading(true);

  try {
    const response = await axios.get(
      `${API_BASE}/api/notifications`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    setNotifications(response.data.notifications || []);
    setUnreadCount(response.data.unreadCount || 0);
  } catch (error) {
    console.error(
      'Failed to load notifications:',
      error.response?.data?.error || error.message
    );
  } finally {
    setNotificationsLoading(false);
  }
};

const markNotificationAsRead = async (notificationId) => {
  try {
    await axios.patch(
      `${API_BASE}/api/notifications/${notificationId}/read`,
      {},
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    setNotifications((current) =>
      current.map((notification) =>
        notification._id === notificationId
          ? { ...notification, isRead: true }
          : notification
      )
    );

    setUnreadCount((current) => Math.max(0, current - 1));
  } catch (error) {
    console.error(
      'Failed to mark notification as read:',
      error.response?.data?.error || error.message
    );
  }
};

const markAllNotificationsAsRead = async () => {
  try {
    await axios.patch(
      `${API_BASE}/api/notifications/read-all`,
      {},
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    setNotifications((current) =>
      current.map((notification) => ({
        ...notification,
        isRead: true,
      }))
    );

    setUnreadCount(0);
  } catch (error) {
    console.error(
      'Failed to mark notifications as read:',
      error.response?.data?.error || error.message
    );
  }
};
  /* -------------------------------------------------
     Initial loading
  -------------------------------------------------- */
  useEffect(() => {
  fetchIssues();
}, []);
  useEffect(() => {
  if (!token) {
    setNotifications([]);
    setUnreadCount(0);
    setShowNotifications(false);
    return;
  }

  fetchNotifications();

  const interval = setInterval(() => {
    fetchNotifications();
  }, 30000);

  return () => clearInterval(interval);
}, [token]);
  useEffect(() => {
  if (!verificationIssueId) return;

  const issue = issues.find(
    (item) => item._id === verificationIssueId
  );

  if (
    issue &&
    issue.imageVerificationStatus !== 'Pending Verification'
  ) {
    return;
  }

  const timer = setInterval(() => {
    fetchIssues();
  }, 3000);

  return () => clearInterval(timer);
}, [verificationIssueId, issues]);

useEffect(() => {
  if (!verificationIssueId) return;

  const verifiedIssue = issues.find(
    (item) => item._id === verificationIssueId
  );

  if (
    verifiedIssue &&
    verifiedIssue.imageVerificationStatus !== 'Pending Verification'
  ) {
    setVerificationProgress(100);

    const timer = setTimeout(() => {
      setVerificationIssueId(null);
      setVerificationProgress(0);
    }, 2500);

    return () => clearTimeout(timer);
  }

  const timer = setInterval(() => {
    setVerificationProgress((previous) =>
      Math.min(previous + 1, 95)
    );
  }, 700);

  return () => clearInterval(timer);
}, [verificationIssueId, issues]);

  /* -------------------------------------------------
     Form input
  -------------------------------------------------- */
  // Authentication functions
const handleAuthChange = (e) => {
  setAuthData({
    ...authData,
    [e.target.name]: e.target.value,
  });
};


const handleForgotPassword = async (e) => {
  e.preventDefault();
  setAuthLoading(true);

  try {
    const res = await axios.post(
      `${API_BASE}/api/auth/forgot-password`,
      { email: authData.email.trim() }
    );

    alert(res.data.message);
    setAuthMode('login');
  } catch (err) {
    alert(
      err.response?.data?.error ||
      'Could not process your request. Please try again.'
    );
  } finally {
    setAuthLoading(false);
  }
};

const handleResetPassword = async (e) => {
  e.preventDefault();

  if (resetPasswordData.newPassword.length < 8) {
    alert('Password must be at least 8 characters long.');
    return;
  }

  if (
    resetPasswordData.newPassword !==
    resetPasswordData.confirmPassword
  ) {
    alert('Passwords do not match.');
    return;
  }

  const resetToken = new URLSearchParams(
    window.location.search
  ).get('token');

  if (!resetToken) {
    alert('Invalid reset link. Please request a new one.');
    return;
  }

  setAuthLoading(true);

  try {
    const res = await axios.post(
      `${API_BASE}/api/auth/reset-password`,
      {
        token: resetToken,
        newPassword: resetPasswordData.newPassword,
      }
    );

    alert(res.data.message);

    setResetPasswordData({
      newPassword: '',
      confirmPassword: '',
    });

    window.history.replaceState({}, document.title, '/');
    setAuthMode('login');
  } catch (err) {
    alert(
      err.response?.data?.error ||
      'Password reset failed. Please try again.'
    );
  } finally {
    setAuthLoading(false);
  }
};


const handleAuthSubmit = async (e) => {
  e.preventDefault();
  setAuthLoading(true);

  const isLogin = authMode === 'login';
  const isNgoRegistration = authMode === 'ngo-register';

  try {
    const endpoint = isLogin
      ? `${API_BASE}/api/auth/login`
      : isNgoRegistration
        ? `${API_BASE}/api/auth/ngo/register`
        : `${API_BASE}/api/auth/register`;

    const payload = isLogin
      ? {
          email: authData.email,
          password: authData.password,
        }
      : isNgoRegistration
        ? {
  name: authData.name.trim(),
  email: authData.email.trim(),
  password: authData.password,
  organizationName: authData.organizationName.trim(),
  city: authData.city.trim(),
}
        : {
            name: authData.name.trim(),
            email: authData.email.trim(),
            password: authData.password,
          };

    const res = await axios.post(endpoint, payload);

    if (!isLogin) {
      alert(
        isNgoRegistration
          ? 'NGO application submitted. You can log in after registration, but dashboard access requires admin approval.'
          : 'Registration successful. Please login.'
      );

      setAuthMode('login');
      setAuthData({
        name: '',
        email: authData.email,
        password: '',
       organizationName: '',
city: '',
      });
      return;
    }

    const { token, user } = res.data;

    localStorage.setItem('civicpulse_token', token);
    localStorage.setItem('civicpulse_user', JSON.stringify(user));

    setToken(token);
    setUser(user);

      setAuthData({
      name: '',
      email: '',
      password: '',
      organizationName: '',
      city: '',
    });

    window.scrollTo({ top: 0 });
  } catch (err) {
    console.error('Authentication error:', err);
    alert(err.response?.data?.error || 'Authentication failed.');
  } finally {
    setAuthLoading(false);
  }
};

const handleLogout = () => {
  localStorage.removeItem('civicpulse_token');
  localStorage.removeItem('civicpulse_user');

  setToken(null);
  setUser(null);

       setNotifications([]);
  setUnreadCount(0);
  setShowNotifications(false);
  setShowMyReports(false);
  setAuthMode('login');

  window.scrollTo({ top: 0 });
};


  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  /* -------------------------------------------------
     Browser GPS
  -------------------------------------------------- */


const getCurrentLocation = () => {
  if (locationRequestRef.current) return;

  if (!navigator.geolocation) {
    setLocationStatus('Location is not supported by this browser.');
    return;
  }

  if (!window.isSecureContext) {
    setLocationStatus('Location requires HTTPS or localhost.');
    return;
  }

  locationRequestRef.current = true;
  setLocationLoading(true);
  setLocationAccuracy(null);
  setLocationStatus('Detecting your current location...');

  navigator.geolocation.getCurrentPosition(
    (position) => {
      locationRequestRef.current = false;
      setLocationLoading(false);

      const { latitude, longitude, accuracy } = position.coords;

      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        setLocationStatus('The browser returned invalid coordinates.');
        return;
      }

      const measuredAccuracy = Math.round(accuracy);

      setLocationAccuracy(measuredAccuracy);

      // Preserve the detected accuracy when updating the selected location.
      setSelectedLocation([latitude, longitude]);

      setFormData((previous) => ({
        ...previous,
        address: `Detected location (accuracy ±${measuredAccuracy} m): ${latitude.toFixed(6)}, ${longitude.toFixed(6)}`,
      }));

      if (accuracy > 100) {
        setLocationStatus(
          `Approximate location: ±${measuredAccuracy} m accuracy. You can move the map marker to the incident location.`
        );
      } else {
        setLocationStatus(
          `Location detected. Accuracy: ±${measuredAccuracy} m.`
        );
      }
    },
    (error) => {
      locationRequestRef.current = false;
      setLocationLoading(false);

      if (error.code === 1) {
        setLocationStatus(
          'Location permission denied. Allow location access in Chrome site settings.'
        );
      } else if (error.code === 2) {
        setLocationStatus(
          'Location unavailable. Check Wi-Fi and Ubuntu location services.'
        );
      } else if (error.code === 3) {
        setLocationStatus(
          'Location request timed out. Please try again.'
        );
      } else {
        setLocationStatus('Unable to detect location. Please try again.');
      }

      console.error('Location error:', error.code, error.message);
    },
    {
      enableHighAccuracy: true,
      timeout: 30000,
      maximumAge: 0,
    }
  );
};

  /* -------------------------------------------------
     Select location from map
  -------------------------------------------------- */


const handleLocationSelect = async (location) => {
  const [latitude, longitude] = location;

  // Update the selected coordinates immediately
  setSelectedLocation([latitude, longitude]);
  setLocationAccuracy(null);

  // Keep a fallback in case address lookup fails
  const fallbackAddress =
    `Selected Location: ${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;

  setFormData((previous) => ({
    ...previous,
    address: fallbackAddress,
  }));

  setLocationStatus('Finding the address for this location...');

  try {
    const response = await fetch(
      `${API_BASE}/api/geocoding/reverse?lat=${latitude}&lon=${longitude}`
    );

    if (!response.ok) {
      throw new Error('Address lookup failed');
    }

    const result = await response.json();
    const readableAddress = result.address;

    if (readableAddress) {
      setFormData((previous) => ({
        ...previous,
        address: readableAddress,
      }));

      setLocationStatus('Readable incident address found.');
    } else {
      setLocationStatus(
        'Address unavailable. Coordinates have been retained.'
      );
    }
  } catch (error) {
    console.error('Address lookup error:', error);

    setLocationStatus(
      'Address lookup unavailable. Coordinates have been retained.'
    );
  }
};

  /* -------------------------------------------------
     Drag marker
  -------------------------------------------------- */
  const handleMarkerDragEnd = (e) => {
    const marker = e.target;

    const position =
      marker.getLatLng();

    handleLocationSelect([
      position.lat,
      position.lng,
    ]);
  };

  /* -------------------------------------------------
     Image upload
  -------------------------------------------------- */
  const handleFileChange = (e) => {
    const file =
      e.target.files[0];

    if (!file) return;

    if (
      file.size >
      10 * 1024 * 1024
    ) {
      alert(
        'Image must be smaller than 10MB.'
      );

      return;
    }

    setSelectedFile(file);

    setFilePreview(
      URL.createObjectURL(file)
    );
  };

  /* -------------------------------------------------
     Submit issue
  -------------------------------------------------- */
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!token || !user) {
  alert('Please login before reporting an issue.');
  return;
  }
    if (!selectedLocation) {
      alert(
        'Please select the incident location on the map.'
      );

      return;
    }

    setLoading(true);

    try {
      const [
        latitude,
        longitude,
      ] = selectedLocation;

      /*
       * IMPORTANT:
       *
       * Leaflet uses:
       * [latitude, longitude]
       *
       * MongoDB GeoJSON uses:
       * [longitude, latitude]
       */

      const data = new FormData();

      data.append(
        'title',
        formData.title
      );

      data.append(
        'category',
        formData.category
      );

      data.append(
      'severity',
      formData.severity
    );

      data.append(
        'description',
        formData.description
      );

      data.append(
        'address',
        formData.address
      );

      data.append('city', formData.city.trim());
      // Send coordinates to backend
      data.append(
        'latitude',
        latitude
      );

      data.append(
        'longitude',
        longitude
      );

      if (selectedFile) {
        data.append(
          'image',
          selectedFile
        );
      }

     const response = await axios.post(
  `${API_BASE}/api/issues`,
  data,
  {
    headers: {
      'Content-Type': 'multipart/form-data',
      Authorization: `Bearer ${token}`,
    },
  }
);

setVerificationProgress(0);
setVerificationIssueId(response.data._id);
      // Reset form
     setFormData({
  title: '',
  category: 'Road Damage / Potholes',
  severity: 'Medium',
  description: '',
  address: '',
  city: '',
});

      setSelectedFile(null);
      setFilePreview(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      // Reload MongoDB issues
      fetchIssues();

    } 
 catch (err) {
  console.error('Submission error:', err);

  
if (
  err.response?.status === 409 &&
  err.response?.data?.duplicate
) {
  setDuplicateIssue(err.response.data.existingIssue);
} else {
  alert(
    err.response?.data?.error ||
    'Could not submit report. Check backend server.'
  );
}

} finally {
  setLoading(false);
}

  };

  /* -------------------------------------------------
     Upvote
  -------------------------------------------------- */

const handleUpvote = async (id) => {
  try {
    const res = await axios.patch(
      `${API_BASE}/api/issues/${id}/upvote`,
      {},
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    setIssues((previous) =>
      previous.map((item) =>
        item._id === id ? res.data : item
      )
    );
  } catch (err) {
    const message =
      err.response?.data?.error || 'Upvote failed';

    alert(message);
  }
};

  /* -------------------------------------------------
     Statistics
  -------------------------------------------------- */

  const totalIssues =
    issues.length;

  const criticalIssues =
    issues.filter(
      (issue) =>
        issue.status?.toLowerCase() ===
        'critical'
    ).length;

  const inProgressIssues =
    issues.filter(
      (issue) =>
        issue.status?.toLowerCase() ===
        'in progress'
    ).length;

  const resolvedIssues =
    issues.filter(
      (issue) =>
        issue.status?.toLowerCase() ===
        'resolved'
    ).length;

      if (user?.role === 'ngo') {
  return (
    <NgoDashboard
      token={token}
      user={user}
      onLogout={handleLogout}
    />
  );
}

      if (user && ['department', 'admin'].includes(user.role)) {
  return (
    <DepartmentDashboard
      token={token}
      user={user}
      onLogout={handleLogout}
    />
  );
}

  return (
    <div className="civic-app">

      {/* =========================================
          NAVBAR
      ========================================== */}

      <header className="civic-navbar">

        <div className="nav-left-group">

          <div className="brand-badge-wrapper">

            <div className="brand-shield">
              <ShieldCheck
                size={20}
                strokeWidth={2.5}
              />
            </div>

            <span className="brand-title-text">
              CivicPulse
            </span>

            <span className="portal-tag">
              Public Portal
            </span>

          </div>


<nav className="nav-links-menu">
  <button
    type="button"
    className="nav-item-btn active"
    onClick={() => {
  setShowMyReports(false);

  document
    .getElementById('report-issue-section')
    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}}
  >
    <PlusCircle size={16} />
    Report Issue
  </button>

  <button
    type="button"
    className="nav-item-btn"
    onClick={() => {
  setShowMyReports(false);

  document
    .getElementById('live-map-section')
    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}}
  >
    <MapPin size={16} />
    Live Map
  </button>

  <button
    type="button"
    className={`nav-item-btn ${showMyReports ? 'active' : ''}`}
    onClick={() => {
      setShowMyReports(true);

      if (token) {
        fetchMyReports();
      } else {
        setMyReportsError('Please log in to view your reports.');
      }

      window.scrollTo({ top: 0, behavior: 'smooth' });
    }}
  >
    <TrendingUp size={16} />
    Track Reports
  </button>
</nav>


        </div>

        {user ? (
  <div className="user-status-card">
        <div className="notification-wrapper">
      <button
        type="button"
        className="notification-bell"
        aria-label={`Notifications, ${unreadCount} unread`}
        aria-expanded={showNotifications}
        onClick={() => {
          setShowNotifications((current) => !current);
          fetchNotifications();
        }}
      >
        <Bell size={20} />

        {unreadCount > 0 && (
          <span className="notification-count">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {showNotifications && (
        <div className="notification-dropdown">
          <div className="notification-header">
            <strong>Notifications</strong>

            {unreadCount > 0 && (
              <button
                type="button"
                className="mark-all-read"
                onClick={markAllNotificationsAsRead}
              >
                Mark all read
              </button>
            )}
          </div>

          {notificationsLoading && notifications.length === 0 ? (
            <p className="notification-empty">Loading notifications...</p>
          ) : notifications.length === 0 ? (
            <p className="notification-empty">
              No notifications yet.
            </p>
          ) : (
            <div className="notification-list">
              {notifications.map((notification) => (
                <button
                  type="button"
                  key={notification._id}
                  className={`notification-item ${
                    notification.isRead ? 'read' : 'unread'
                  }`}
                  onClick={() => {
                    if (!notification.isRead) {
                      markNotificationAsRead(notification._id);
                    }
                  }}
                >
                  <span className="notification-item-title">
                    {notification.title}
                  </span>

                  <span className="notification-message">
                    {notification.message}
                  </span>

                  <span className="notification-date">
                    {new Date(notification.createdAt).toLocaleString()}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
    <div className="user-avatar-badge">
      {user.name?.charAt(0).toUpperCase()}
    </div>

    <div className="user-details">

      <div className="user-name">
        {user.name}
      </div>

      <div className="user-indicator">
        ● Logged In
      </div>

    </div>

    <button
      type="button"
      className="refresh-map-button"
      onClick={handleLogout}
    >
      Logout
    </button>

  </div>
) : (
  <button
    type="button"
    className="gps-button"
    onClick={() => {
      setAuthMode('login');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }}
  >
    Login
  </button>
)}

      </header>

      {/* =========================================
          PAGE HEADER
      ========================================== */}


{!user && (
  <section
className="grid-panel auth-layout-panel"    style={{ margin: '25px 5% 0' }}
  >
    <div className="panel-header">
      <div>
        <h2 className="panel-heading">
          {authMode === 'forgot-password'
            ? 'Forgot Password'
            : authMode === 'reset-password'
              ? 'Create New Password'
              : authMode === 'login'
                ? 'Account Login'
                : authMode === 'ngo-register'
                  ? 'NGO Registration'
                  : 'Citizen Registration'}
        </h2>

        <p className="panel-subheading">
          {authMode === 'forgot-password'
            ? 'Enter your registered email to receive a password reset link.'
            : authMode === 'reset-password'
              ? 'Choose a new password for your CivicPulse account.'
              : authMode === 'login'
                ? 'Login to report, track, or manage civic issues.'
                : authMode === 'ngo-register'
                  ? 'Register your organization to help with civic issues. Admin approval is required.'
                  : 'Create your citizen account to report issues.'}
        </p>
      </div>
    </div>

    {/* FORGOT PASSWORD FORM */}
    {authMode === 'forgot-password' ? (
      <form onSubmit={handleForgotPassword} className="incident-form">
        <div className="form-field-group">
          <label className="field-label">
            Registered Email <span>*</span>
          </label>

          <input
            className="text-control"
            type="email"
            placeholder="Enter your registered email"
            value={authData.email}
            onChange={handleAuthChange}
            name="email"
            required
          />
        </div>

        <button
          type="submit"
          className="btn-report-submit"
          disabled={authLoading}
        >
          {authLoading ? 'Please wait...' : 'Send Reset Link'}
        </button>

        <p className="submit-note">
          Remember your password?{' '}
          <button
            type="button"
            className="auth-mode-link"
            onClick={() => setAuthMode('login')}
          >
            Back to Login
          </button>
        </p>
      </form>

    ) : authMode === 'reset-password' ? (

      /* RESET PASSWORD FORM */
      <form onSubmit={handleResetPassword} className="incident-form">
        <div className="form-field-group">
          <label className="field-label">
            New Password <span>*</span>
          </label>

          <input
            className="text-control"
            type="password"
            placeholder="Enter new password"
            autoComplete="new-password"
            minLength={8}
            value={resetPasswordData.newPassword}
            onChange={(e) =>
              setResetPasswordData({
                ...resetPasswordData,
                newPassword: e.target.value,
              })
            }
            required
          />
        </div>

        <div className="form-field-group">
          <label className="field-label">
            Confirm New Password <span>*</span>
          </label>

          <input
            className="text-control"
            type="password"
            placeholder="Confirm new password"
            autoComplete="new-password"
            minLength={8}
            value={resetPasswordData.confirmPassword}
            onChange={(e) =>
              setResetPasswordData({
                ...resetPasswordData,
                confirmPassword: e.target.value,
              })
            }
            required
          />
        </div>

        <button
          type="submit"
          className="btn-report-submit"
          disabled={authLoading}
        >
          {authLoading ? 'Please wait...' : 'Reset Password'}
        </button>

        <p className="submit-note">
          <button
            type="button"
            className="auth-mode-link"
            onClick={() => setAuthMode('login')}
          >
            Back to Login
          </button>
        </p>
      </form>

    ) : (

      /* EXISTING LOGIN AND REGISTRATION FORM */
      <form onSubmit={handleAuthSubmit} className="incident-form">

        {authMode !== 'login' && (
          <div className="form-field-group">
            <label className="field-label">
              Contact Person Name <span>*</span>
            </label>

            <input
              className="text-control"
              type="text"
              name="name"
              placeholder="Enter your name"
              value={authData.name}
              onChange={handleAuthChange}
              required
            />
          </div>
        )}

       {authMode === 'ngo-register' && (
  <>
    <div className="form-field-group">
      <label className="field-label">
        Organization Name <span>*</span>
      </label>

      <input
        className="text-control"
        type="text"
        name="organizationName"
        placeholder="Enter registered organization name"
        value={authData.organizationName}
        onChange={handleAuthChange}
        required
      />
    </div>

    <div className="form-field-group">
      <label className="field-label">
        City <span>*</span>
      </label>

      <input
        className="text-control"
        type="text"
        name="city"
        placeholder="Enter your city"
        value={authData.city}
        onChange={handleAuthChange}
        required
      />
    </div>
  </>
)}

        <div className="form-field-group">
          <label className="field-label">
            Email <span>*</span>
          </label>

          <input
            className="text-control"
            type="email"
            name="email"
            placeholder="Enter your email"
            value={authData.email}
            onChange={handleAuthChange}
            required
          />
        </div>

        <div className="form-field-group">
          <label className="field-label">
            Password <span>*</span>
          </label>

          <input
            className="text-control"
            type="password"
            name="password"
            placeholder={
              authMode === 'ngo-register'
                ? 'At least 8 characters'
                : 'Enter your password'
            }
            value={authData.password}
            onChange={handleAuthChange}
            minLength={authMode === 'ngo-register' ? 8 : undefined}
            required
          />
        </div>

        {authMode === 'login' && (
          <p className="submit-note" style={{ textAlign: 'right' }}>
            <button
              type="button"
              className="auth-mode-link"
              onClick={() => setAuthMode('forgot-password')}
            >
              Forgot Password?
            </button>
          </p>
        )}

        <button
          type="submit"
          className="btn-report-submit"
          disabled={authLoading}
        >
          {authLoading
            ? 'Please wait...'
            : authMode === 'login'
              ? 'Login'
              : authMode === 'ngo-register'
                ? 'Submit NGO Application'
                : 'Create Account'}
        </button>

        {authMode === 'login' ? (
          <>
            <p className="submit-note">
              New citizen?{' '}
              <button
                type="button"
                className="auth-mode-link"
                onClick={() => setAuthMode('register')}
              >
                Create an account
              </button>
            </p>

            <p className="submit-note">
              Represent an NGO?{' '}
              <button
                type="button"
                className="auth-mode-link"
                onClick={() => setAuthMode('ngo-register')}
              >
                Register your organization
              </button>
            </p>
          </>
        ) : (
          <p className="submit-note">
            Already registered?{' '}
            <button
              type="button"
              className="auth-mode-link"
              onClick={() => setAuthMode('login')}
            >
              Login
            </button>
          </p>
        )}
           </form>
    )}

    {/* RIGHT SIDE: CIVICPULSE WELCOME PANEL */}
    <div className="auth-side-panel">
      <div className="auth-side-content">
        <div className="auth-side-icon">
          <ShieldCheck size={34} />
        </div>

        <span className="auth-side-tag">
          SMART CITY · BETTER COMMUNITY
        </span>

        <h2>
          Together, let's make
          <span> our city better.</span>
        </h2>

        <p>
          CivicPulse connects citizens, government departments,
          and NGOs to report civic issues, track progress,
          and build cleaner, safer communities.
        </p>

        <div className="auth-feature-list">
          <div>✓ Report civic issues with precise locations</div>
          <div>✓ Track complaints in real time</div>
          <div>✓ Support transparent issue resolution</div>
        </div>

        <div className="auth-side-bottom">
          <MapPin size={18} />
          <span>Every report brings change closer.</span>
        </div>
      </div>
    </div>

  </section>
)}


      <section className="page-intro">

        <div>

          <div className="intro-label">
            CIVIC ISSUE MANAGEMENT
          </div>

          <h1>
            Make your city better,
            <span> one report at a time.</span>
          </h1>

          <p>
            Report infrastructure problems,
            select the exact location and help
            resolve civic issues faster.
          </p>

        </div>

        <div className="location-status-card">

          <div className="location-status-icon">
            <MapPin size={20} />
          </div>

          <div>

            <strong>
              {locationStatus}
            </strong>


<span>
  {selectedLocation
    ? `${selectedLocation[0].toFixed(6)}° N, ${selectedLocation[1].toFixed(6)}° E${
        locationAccuracy !== null
          ? ` · Accuracy ±${locationAccuracy} m`
          : ''
      }`
    : 'Location not detected yet'}
</span>


          </div>

        </div>

      </section>

      {/* =========================================
          STATISTICS
      ========================================== */}

      <section className="stats-container">

        <div className="stat-card">

          <div className="stat-icon stat-blue">
            📋
          </div>

          <div>
            <span>Total Reports</span>
            <strong>{totalIssues}</strong>
          </div>

        </div>

        <div className="stat-card">

          <div className="stat-icon stat-red">
            ⚠
          </div>

          <div>
            <span>Critical</span>
            <strong>{criticalIssues}</strong>
          </div>

        </div>

        <div className="stat-card">

          <div className="stat-icon stat-orange">
            🔄
          </div>

          <div>
            <span>In Progress</span>
            <strong>{inProgressIssues}</strong>
          </div>

        </div>

        <div className="stat-card">

          <div className="stat-icon stat-green">
            ✓
          </div>

          <div>
            <span>Resolved</span>
            <strong>{resolvedIssues}</strong>
          </div>

        </div>

      </section>

      {/* =========================================
          MAIN DASHBOARD
      ========================================== */}

      {showMyReports && (
        <section
          className="grid-panel"
          style={{ margin: '25px 5%', padding: '24px' }}
        >
          <div className="panel-header">
            <div>
              <h2 className="panel-heading">My Reports</h2>
              <p className="panel-subheading">
                Track the progress and resolution of your civic complaints.
              </p>
            </div>

            <button
              type="button"
              className="refresh-map-button"
              onClick={fetchMyReports}
              disabled={myReportsLoading || !token}
            >
              {myReportsLoading ? 'Loading...' : 'Refresh'}
            </button>
          </div>

          {!token ? (
            <p>Please log in to view your reports.</p>
          ) : myReportsLoading && myReports.length === 0 ? (
            <p>Loading your reports...</p>
          ) : myReportsError ? (
            <div>
              <p role="alert">{myReportsError}</p>
              <button
                type="button"
                className="refresh-map-button"
                onClick={fetchMyReports}
              >
                Try Again
              </button>
            </div>
          ) : (
            <>
              <div className="stats-container">
                <div className="stat-card">
                  <div className="stat-icon stat-blue">📋</div>
                  <div>
                    <span>Total Reports</span>
                    <strong>{myReports.length}</strong>
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-icon stat-orange">🔄</div>
                  <div>
                    <span>In Progress</span>
                    <strong>
                      {myReports.filter(
                        (issue) => issue.status === 'In Progress'
                      ).length}
                    </strong>
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-icon stat-green">✓</div>
                  <div>
                    <span>Resolved</span>
                    <strong>
                      {myReports.filter(
                        (issue) => issue.status === 'Resolved'
                      ).length}
                    </strong>
                  </div>
                </div>
              </div>

              {myReports.length === 0 ? (
                <p>You haven't submitted any reports yet.</p>
              ) : (
                <div style={{ display: 'grid', gap: '20px' }}>
                  {myReports.map((issue) => (
                    <article
                      key={issue._id}
                      style={{
                        border: '1px solid #dbe2ea',
                        borderRadius: '12px',
                        padding: '18px',
                        overflowWrap: 'anywhere',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '12px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <h3 style={{ margin: 0 }}>
                          {issue.title || issue.category || 'Civic Report'}
                        </h3>

                        <span>
                          <strong>Status:</strong> {issue.status || 'Reported'}
                        </span>
                      </div>

                      <p>
                        <strong>Report ID:</strong> {issue._id}
                      </p>
                      <p>
                        <strong>Submitted:</strong>{' '}
                        {issue.createdAt
                          ? new Date(issue.createdAt).toLocaleString()
                          : 'Date unavailable'}
                      </p>
                      <p>
                        <strong>Category:</strong> {issue.category || 'N/A'}
                      </p>
                      <p>
                        <strong>Severity:</strong> {issue.severity || 'N/A'}
                      </p>
                      <p>
                        <strong>Department:</strong> {issue.department || 'N/A'}
                      </p>
                      <p>
                        <strong>Location:</strong>{' '}
                        {issue.location?.address || 'Location unavailable'}
                      </p>
                      <p>
                        <strong>Description:</strong>{' '}
                        {issue.description || 'No description provided.'}
                      </p>

                      {issue.imageUrl && (
                        <div style={{ margin: '14px 0' }}>
                          <p><strong>Original complaint photo</strong></p>
                          <img
                            src={
                              issue.imageUrl.startsWith('http')
                                ? issue.imageUrl
                                : `${API_BASE}${issue.imageUrl.startsWith('/') ? '' : '/'}${issue.imageUrl}`
                            }
                            alt="Original complaint"
                            loading="lazy"
                            style={{
                              width: '100%',
                              maxWidth: '420px',
                              maxHeight: '280px',
                              objectFit: 'contain',
                              borderRadius: '8px',
                            }}
                          />
                        </div>
                      )}

                     
{issue.imageVerificationStatus && (
  <div
    style={{
      marginTop: '14px',
      padding: '14px',
      borderRadius: '10px',
      background:
        issue.imageVerificationStatus === 'Mismatch'
          ? '#FEE2E2'
          : issue.imageVerificationStatus === 'Likely Relevant'
          ? '#DCFCE7'
          : issue.imageVerificationStatus === 'Needs Review'
          ? '#FEF3C7'
          : '#DBEAFE',
      border: `1px solid ${
        issue.imageVerificationStatus === 'Mismatch'
          ? '#DC2626'
          : issue.imageVerificationStatus === 'Likely Relevant'
          ? '#16A34A'
          : issue.imageVerificationStatus === 'Needs Review'
          ? '#D97706'
          : '#2563EB'
      }`,
    }}
  >
    <strong
      style={{
        fontSize: '16px',
        color:
          issue.imageVerificationStatus === 'Mismatch'
            ? '#B91C1C'
            : issue.imageVerificationStatus === 'Likely Relevant'
            ? '#166534'
            : issue.imageVerificationStatus === 'Needs Review'
            ? '#92400E'
            : '#1D4ED8',
      }}
    >
      {issue.imageVerificationStatus === 'Mismatch'
        ? '❌ MISMATCH — REPORT REJECTED'
        : issue.imageVerificationStatus === 'Likely Relevant'
        ? '✅ RELEVANT — VERIFIED'
        : issue.imageVerificationStatus === 'Needs Review'
        ? '⚠️ NEEDS MANUAL REVIEW'
        : issue.imageVerificationStatus === 'Pending Verification'
        ? '🔄 AI VERIFICATION IN PROGRESS'
        : 'ℹ️ NOT CHECKED'}
    </strong>

    {issue.imageVerificationReason && (
      <p style={{ marginBottom: 0 }}>
        <strong>AI Reason:</strong>{' '}
        {issue.imageVerificationReason}
      </p>
    )}
  </div>
)}


                      <div style={{ marginTop: '18px' }}>
                        <h4>Status history</h4>

                        {issue.statusHistory?.length ? (
                          <ol style={{ paddingLeft: '22px' }}>
                            {issue.statusHistory.map((entry, index) => (
                              <li key={`${issue._id}-history-${index}`} style={{ marginBottom: '12px' }}>
                                <strong>{entry.status}</strong>
                                <div>
                                  {entry.changedAt
                                    ? new Date(entry.changedAt).toLocaleString()
                                    : 'Date unavailable'}
                                </div>
                                {entry.note && <p>{entry.note}</p>}
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <p>No status history is available yet.</p>
                        )}
                      </div>

                      {issue.status === 'Resolved' && (
                        <div
                          style={{
                            marginTop: '16px',
                            padding: '14px',
                            background: '#f0fdf4',
                            borderRadius: '8px',
                          }}
                        >
                          <h4>Resolution details</h4>
                          <p>
                            <strong>Resolution note:</strong>{' '}
                            {issue.resolutionNote || 'No resolution note provided.'}
                          </p>
                          <p>
                            <strong>Resolved on:</strong>{' '}
                            {issue.resolvedAt
                              ? new Date(issue.resolvedAt).toLocaleString()
                              : 'Date unavailable'}
                          </p>
                          {issue.resolvedBy?.name && (
                            <p>
                              <strong>Resolved by:</strong> {issue.resolvedBy.name}
                            </p>
                          )}

                          {issue.repairImageUrl ? (
                            <div>
                              <p><strong>Repair photo</strong></p>
                              <img
                                src={
                                  issue.repairImageUrl.startsWith('http')
                                    ? issue.repairImageUrl
                                    : `${API_BASE}${issue.repairImageUrl.startsWith('/') ? '' : '/'}${issue.repairImageUrl}`
                                }
                                alt="Completed repair"
                                loading="lazy"
                                style={{
                                  width: '100%',
                                  maxWidth: '420px',
                                  maxHeight: '280px',
                                  objectFit: 'contain',
                                  borderRadius: '8px',
                                }}
                              />
                            </div>
                          ) : (
                            <p>Repair photo has not been provided.</p>
                          )}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      <main className="app-viewport">

      
{verificationIssueId && (() => {
  const verifiedIssue = issues.find(
    (item) => item._id === verificationIssueId
  );

  const status = verifiedIssue?.imageVerificationStatus;

  const isPending =
    !verifiedIssue || status === 'Pending Verification';

  const isRejected =
    status === 'Mismatch' ||
    verifiedIssue?.status === 'Rejected';

  const isRelevant = status === 'Likely Relevant';
  const isReview = status === 'Needs Review';

  const statusColor = isPending
    ? '#2563eb'
    : isRejected
    ? '#dc2626'
    : isRelevant
    ? '#16a34a'
    : '#d97706';

  const statusTitle = isPending
    ? 'AI IMAGE VERIFICATION'
    : isRejected
    ? 'REPORT REJECTED'
    : isRelevant
    ? 'IMAGE VERIFIED'
    : 'MANUAL REVIEW REQUIRED';

  const statusMessage = isPending
    ? 'Checking your complaint image...'
    : isRejected
    ? 'Your complaint was rejected because the image does not match the reported issue.'
    : isRelevant
    ? 'Your complaint image appears relevant and has passed AI verification.'
    : 'Your complaint image needs further manual verification.';

  return (
    <div className="verification-modal-overlay">
      <div className="verification-modal">

        
{isPending ? (
  <div className="ai-verification-emoji">🤖</div>
) : (
  <ShieldCheck
    size={42}
    color={statusColor}
  />
)}


        <h2 style={{ color: statusColor }}>
          {statusTitle}
        </h2>

        <p>{statusMessage}</p>

        <div className="verification-progress">
          <div
            className="verification-progress-fill"
            style={{
              width: `${verificationProgress}%`,
              backgroundColor: statusColor,
            }}
          />
        </div>

        <p style={{ color: statusColor }}>
          {verificationProgress}%
        </p>

        {!isPending && (
          <div
            style={{
              backgroundColor: isRejected
                ? '#fef2f2'
                : isRelevant
                ? '#f0fdf4'
                : '#fffbeb',
              border: `1px solid ${statusColor}`,
              borderRadius: '10px',
              padding: '12px',
              marginTop: '12px',
              color: statusColor,
            }}
          >
            <strong>{status}</strong>

            {verifiedIssue?.imageVerificationReason && (
              <p style={{ color: '#374151' }}>
                {verifiedIssue.imageVerificationReason}
              </p>
            )}
          </div>
        )}

        <small>
          {isPending
            ? 'Please wait while AI checks your image.'
            : 'Returning to the portal automatically...'}
        </small>

      </div>
    </div>
  );
})()}

        {/* =====================================
            LEFT: REPORT FORM
        ====================================== */}

<section id="report-issue-section" className="grid-panel">
          <div className="panel-header">

            <div>

              <h2 className="panel-heading">
                <Camera
                  size={19}
                  color="#2563eb"
                />

                Report New Incident
              </h2>

              <p className="panel-subheading">
                Submit geotagged infrastructure
                and civic issues directly.
              </p>

            </div>

            <span className="required-badge">
              Required
            </span>

          </div>

          <form
            onSubmit={handleSubmit}
            className="incident-form"
          >

            {/* TITLE */}

            <div className="form-field-group">

              <label className="field-label">
                Issue Title
                <span>*</span>
              </label>

              <input
                className="text-control"
                type="text"
                name="title"
                placeholder="e.g., Damaged manhole cover near market"
                value={formData.title}
                onChange={handleChange}
                required
              />

            </div>

            {/* CATEGORY */}

            <div className="form-field-group">

              <label className="field-label">
                Category
                <span>*</span>
              </label>

              <select
                className="select-control"
                name="category"
                value={formData.category}
                onChange={handleChange}
              >

                <option value="Road Damage / Potholes">
                  Road Damage / Potholes
                </option>

                <option value="Streetlight Fault">
                  Streetlight Fault
                </option>

                <option value="Garbage Overflow">
                  Garbage Overflow
                </option>

                <option value="Water Supply Issue">
                  Water Supply Issue
                </option>

              </select>

            </div>


{/* SEVERITY */}

<div className="form-field-group">
  <label className="field-label">
    Issue Severity
    <span>*</span>
  </label>

  <select
    className="select-control"
    name="severity"
    value={formData.severity}
    onChange={handleChange}
    required
  >
    <option value="Low">Low</option>
    <option value="Medium">Medium</option>
    <option value="High">High</option>
    <option value="Critical">Critical</option>
  </select>
</div>

            {/* DESCRIPTION */}

            <div className="form-field-group">

              <label className="field-label">
                Problem Description
                <span>*</span>
              </label>

              <textarea
                className="textarea-control"
                rows="3"
                name="description"
                placeholder="Describe the severity and landmarks..."
                value={formData.description}
                onChange={handleChange}
                required
              />

            </div>

            {/* LOCATION */}

            <div className="location-selection-card">

              <div className="location-card-left">

                <div className="location-card-icon">
                  <Crosshair size={17} />
                </div>

                <div>

                  <strong>
                    Incident Location
                  </strong>

                  <span>
                    {selectedLocation
                      ? `${selectedLocation[0].toFixed(
                          6
                        )}° N, ${selectedLocation[1].toFixed(
                          6
                        )}° E`
                      : 'No location selected'}
                  </span>

                </div>

              </div>

              <button
                type="button"
                className="gps-button"
                onClick={getCurrentLocation}
                disabled={locationLoading}
              >
                <Crosshair size={14} />

                {locationLoading
                  ? 'Detecting...'
                  : 'Use My Location'}
              </button>

            </div>

            <div className="location-help">

              <MapPin size={14} />

              <span>
                You can use your GPS location,
                click anywhere on the map, or
                drag the blue marker to the exact
                incident location.
              </span>

            </div>

            {/* ADDRESS */}

            <div className="form-field-group">

              <label className="field-label">
                Location Details
              </label>

              <input
                className="text-control"
                type="text"
                name="address"
                placeholder="Nearby landmark or address"
                value={formData.address}
                onChange={handleChange}
              />

            </div>
                  <div className="form-field-group">
  <label className="field-label">
    City <span>*</span>
  </label>

  <input
    className="text-control"
    type="text"
    name="city"
    placeholder="Enter your city"
    value={formData.city}
    onChange={handleChange}
    required
  />
</div>
            {/* IMAGE */}

           
{/* IMAGE */}

<div className="form-field-group">
  <label className="field-label">
    Photographic Evidence
  </label>

  {/* Gallery Upload */}
  <input
    type="file"
    ref={fileInputRef}
    className="hidden-file-input"
    accept="image/jpeg,image/png,image/webp"
    onChange={handleFileChange}
  />

  {/* Camera Capture */}
  <input
    type="file"
    ref={cameraInputRef}
    className="hidden-file-input"
    accept="image/*"
    capture="environment"
    onChange={handleFileChange}
  />

  <div
    style={{
      display: 'flex',
      gap: '12px',
      flexWrap: 'wrap',
      marginBottom: '15px',
    }}
  >
    <button
      type="button"
      className="gps-button"
      onClick={() => cameraInputRef.current?.click()}
    >
      <Camera size={16} />
      Take Photo
    </button>

    <button
      type="button"
      className="gps-button"
      onClick={() => fileInputRef.current?.click()}
    >
      <UploadCloud size={16} />
      Upload Photo
    </button>
  </div>

  {filePreview ? (
    <div className="image-preview-wrapper">
      <img
        src={filePreview}
        alt="Selected incident"
        className="image-preview"
      />

      <p className="dropzone-text">
        Photo selected successfully
      </p>

      <button
        type="button"
        className="gps-button"
        onClick={() => {
          setSelectedFile(null);
          setFilePreview(null);
        }}
      >
        Remove Photo
      </button>
    </div>
  ) : (
    <div className="upload-content">
      <Camera size={28} color="#94a3b8" />

      <p className="dropzone-text">
        Capture a photo or upload existing evidence
      </p>

      <span className="dropzone-sub">
        JPEG, PNG or WebP up to 10MB
      </span>
    </div>
  )}
</div>


            {/* AI */}

            <div className="ai-status">

              <div className="ai-icon">
                ✦
              </div>

              <div className="ai-text">

                <strong>
                  AI Image Authenticity Check
                </strong>

                <span>
                  Image verification can be
                  performed before final validation.
                </span>

              </div>

              <span className="ai-valid-tag">
                Active
              </span>

            </div>

            {/* SUBMIT */}

            <button
              type="submit"
              className="btn-report-submit"
              disabled={loading}
            >
              {loading
                ? 'Submitting...'
                : 'Submit Incident Report →'}
            </button>

            <p className="submit-note">
              The selected map coordinates will
              be attached to this report.
            </p>

          </form>

        </section>

        {/* =====================================
            RIGHT: MAP
        ====================================== */}

<section id="live-map-section" className="grid-panel map-panel">
          <div className="panel-header">

            <div>

              <h2 className="panel-heading">

                <MapPin
                  size={19}
                  color="#2563eb"
                />

                Real-Time Geospatial Grid

              </h2>

              <p className="panel-subheading">
                Live geotagged issue incidents
                across assigned sectors.
              </p>

            </div>

            <div className="stream-live-pill">

              <span className="pulse-circle"></span>

              Live Stream

            </div>

          </div>

          <div className="map-instruction">

            <MapPin size={14} />

            <span>
              Click the map to select a location.
              Drag the blue marker to fine-tune it.
            </span>

          </div>

          <div className="leaflet-frame">

            <MapContainer
              center={
                selectedLocation ||
                defaultCoords
              }
              zoom={13}
              scrollWheelZoom={true}
              style={{
                height: '100%',
                width: '100%',
              }}
            >

              <TileLayer
                attribution="&copy; OpenStreetMap contributors"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />

              {/* Recenter when GPS/location changes */}

              <RecenterMap
                position={selectedLocation}
              />

              {/* Map click */}

              <MapClickHandler
                onLocationSelect={
                  handleLocationSelect
                }
              />

              {/* =================================
                  SELECTED INCIDENT MARKER
              ================================== */}

              {selectedLocation && (

                <Marker
                  position={selectedLocation}
                  draggable={true}
                  eventHandlers={{
                    dragend:
                      handleMarkerDragEnd,
                  }}
                >

                  <Popup>

                    <div className="selected-popup">

                      <strong>
                        Selected Incident Location
                      </strong>

                      <p>
                        Drag this marker to the
                        exact location of the issue.
                      </p>

                      <small>
                        Latitude:{' '}
                        {selectedLocation[0].toFixed(
                          6
                        )}
                        <br />
                        Longitude:{' '}
                        {selectedLocation[1].toFixed(
                          6
                        )}
                      </small>

                    </div>

                  </Popup>

                </Marker>

              )}

              {/* =================================
                  MONGODB ISSUE MARKERS
              ================================== */}

              {issues.map((issue) => {

                /*
                 * Backend should store:
                 *
                 * coordinates: [
                 *   longitude,
                 *   latitude
                 * ]
                 */

                const coordinates =
                  issue.location?.coordinates;

                if (
                  !coordinates ||
                  coordinates.length < 2
                ) {
                  return null;
                }

                const latitude =
                  Number(coordinates[0]);

                const longitude =
                  Number(coordinates[1]);

                if (
                  Number.isNaN(latitude) ||
                  Number.isNaN(longitude)
                ) {
                  return null;
                }

                return (

                  <Marker
                    key={issue._id}
                    position={[
                      latitude,
                      longitude,
                    ]}
                    icon={getStatusMarker(issue.status)}                  >

                    <Popup>

                      <div className="custom-popup">

                        {issue.imageUrl && (

                          <img
                            src={issue.imageUrl}
                            alt={issue.title}
                            className="popup-image"
                          />

                        )}

                        <h4>
                          {issue.title}
                        </h4>

                        <p>
                          {issue.description}
                        </p>
                        <div className="popup-lifecycle">
                          <p>
                            <strong>Current status:</strong>{' '}
                            {issue.status || 'Reported'}
                          </p>

                          {issue.resolutionNote && (
                            <div>
                              <strong>Resolution details:</strong>
                              <p>{issue.resolutionNote}</p>
                            </div>
                          )}

                          {issue.repairImageUrl && (
                            <div>
                              <strong>After-repair photo:</strong>
                              <a
                                href={issue.repairImageUrl}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <img
                                  src={issue.repairImageUrl}
                                  alt={`${issue.title} after repair`}
                                  className="popup-image"
                                />
                                View repair evidence
                              </a>
                            </div>
                          )}

                          {issue.statusHistory?.length > 0 && (
                            <div>
                              <strong>Complaint history:</strong>
                              <ul>
                                {issue.statusHistory.map((entry, index) => (
                                  <li key={`${entry.changedAt}-${index}`}>
                                    <strong>{entry.status}</strong>
                                    {entry.changedAt && (
                                      <small>
                                        {' '}
                                        — {new Date(entry.changedAt).toLocaleString()}
                                      </small>
                                    )}
                                    {entry.note && <p>{entry.note}</p>}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>

                        <div className="popup-bottom">

                          <span className="popup-tag">
                            {issue.category}
                          </span>
                          <span className="popup-tag">
                      Severity: {issue.severity || 'Medium'}
                        </span>

                          <span className="popup-tag">
                      Department: {issue.department || 'General Department'}
                          </span>

                          <span className="popup-tag">
                            Priority: {issue.priority || 'Low'}
                          </span>
                          <button
                            className="upvote-button"
                            onClick={() =>
                              handleUpvote(
                                issue._id
                              )
                            }
                          >
                            ▲ {issue.upvotes || 0}
                          </button>

                        </div>

                        {issue.location
                          ?.address && (

                          <small className="popup-address">
                            📍{' '}
                            {issue.location.address}
                          </small>

                        )}

                      </div>

                    </Popup>

                  </Marker>

                );
              })}

            </MapContainer>

            <div className="map-count-badge">

              <span></span>

              {issues.length} reports

            </div>

          </div>

          <div className="map-status-bar">

            <div className="legend-items-list">

              <span className="legend-chip">
                <span className="circle-critical"></span>
                Critical
              </span>

              <span className="legend-chip">
                <span className="circle-progress"></span>
                In Progress
              </span>

              <span className="legend-chip">
                <span className="circle-resolved"></span>
                Resolved
              </span>

            </div>

            <button
              className="refresh-map-button"
              onClick={fetchIssues}
            >
              ↻ Refresh
            </button>

          </div>

        </section>

      </main>

      
      {/* Duplicate Complaint Popup */}
      {duplicateIssue && (
        <div
          className="duplicate-modal-overlay"
          onClick={() => setDuplicateIssue(null)}
        >
          <div
            className="duplicate-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="duplicate-modal-header">
              <div className="duplicate-warning-icon">
                !
              </div>

              <div>
                <h2>Duplicate Complaint Detected</h2>
                <p>Your report was not submitted.</p>
              </div>

              <button
                className="duplicate-close-icon"
                onClick={() => setDuplicateIssue(null)}
              >
                ×
              </button>
            </div>

            <div className="duplicate-modal-body">
              <div className="duplicate-rejection-message">
                A similar complaint already exists within
                5 metres of your selected location.
              </div>

              {duplicateIssue.imageUrl ? (
                <a
                  href={duplicateIssue.imageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="duplicate-image-link"
                >
                  <img
                    src={duplicateIssue.imageUrl}
                    alt="Existing complaint"
                    className="duplicate-issue-image"
                  />
                  <span>Click image to view full photo ↗</span>
                </a>
              ) : (
                <div className="duplicate-no-image">
                  No complaint image available
                </div>
              )}

              <h3>Existing Complaint Details</h3>

              <div className="duplicate-details-grid">
                <div>
                  <span>Complaint ID</span>
                  <strong>{String(duplicateIssue.id).slice(-8)}</strong>
                </div>

                <div>
                  <span>Category</span>
                  <strong>{duplicateIssue.category}</strong>
                </div>

                <div>
                  <span>Status</span>
                  <strong>{duplicateIssue.status}</strong>
                </div>

                <div>
                  <span>Distance</span>
                  <strong>{duplicateIssue.distance} metres</strong>
                </div>
              </div>

              <div className="duplicate-existing-title">
                <span>Reported Issue</span>
                <strong>{duplicateIssue.title}</strong>
              </div>

              {duplicateIssue.address && (
                <div className="duplicate-existing-title">
                  <span>Location</span>
                  <strong>{duplicateIssue.address}</strong>
                </div>
              )}
            </div>

            <div className="duplicate-modal-footer">
              <button
                className="duplicate-dismiss-button"
                onClick={() => setDuplicateIssue(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}


      {/* =========================================
          FOOTER
      ========================================== */}

      <footer className="civic-footer">

        <div>

          <strong>
            CivicPulse
          </strong>

          <span>
            Community-powered civic issue reporting
          </span>

        </div>

        <span>
          Secure · Transparent · Community Driven
        </span>

      </footer>

    </div>
  );
}

export default App;
