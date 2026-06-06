// ═══════════════════════════════════════════════════════════
// JOBSYNCAI SEEKER DASHBOARD — Panel Logic & API Integration
// ═══════════════════════════════════════════════════════════

let currentPanel = 'dashboard';
let dashboardData = {};
let userProfile = {};
let allJobs = [];
let userApps = [];
let resumeExpanded = false;
let currentConversationId = null;
let quizData = null;
let quizAnswers = [];
let quizCurrentQ = 0;
let analyticsCharts = {};

// ── MOBILE LOCAL SIDEBAR DROPDOWN ────────────────
function toggleLocalSidebar() {
  const sidebar = document.querySelector('.local-sidebar');
  if (sidebar) {
    sidebar.classList.toggle('expanded');
  }
}

// ── PANEL SWITCHING ──────────────────────────────
function switchDashPanel(panelName, el) {
  currentPanel = panelName;
  // Toggle back button visibility based on active panel
  const backBtn = document.getElementById('backToDashBtn');
  if (backBtn) {
    backBtn.style.display = panelName === 'dashboard' ? 'none' : 'inline-flex';
  }
  // Hide all panels
  document.querySelectorAll('.dash-panel').forEach(p => p.classList.remove('active'));
  const target = document.getElementById('panel-' + panelName);
  if (target) target.classList.add('active');

  // Update sidebar active state
  document.querySelectorAll('.sidebar-item').forEach(s => s.classList.remove('active'));
  if (el) el.classList.add('active');

  // Collapse local sidebar on mobile after selecting a menu item, and update toggle button text
  const localSidebar = document.querySelector('.local-sidebar');
  if (localSidebar) {
    localSidebar.classList.remove('expanded');
  }
  const activeTextEl = document.getElementById('activeDropdownMenuText');
  if (activeTextEl && el) {
    activeTextEl.innerHTML = el.innerHTML;
  }

  // Update header
  const titles = {
    dashboard: ['Dashboard', 'Welcome back! Here\'s your career overview.'],
    profile: ['My Profile', 'Edit your personal details and preferences'],
    resume: ['Resume Builder', 'View and manage your AI-generated resume'],
    applications: ['Applications', 'Track all your job applications'],
    saved: ['Saved Jobs', 'Jobs you\'ve bookmarked for later'],
    coach: ['AI Career Coach', 'Get personalized career guidance'],
    interviews: ['Interviews', 'Manage your upcoming and past interviews'],
    messages: ['Messages', 'Chat with recruiters about your applications'],
    learning: ['Learning Hub', 'Curated resources to grow your skills'],
    assessments: ['Skill Assessments', 'Test your knowledge and earn badges'],
    settings: ['Settings', 'Customize your experience']
  };
  const [title, sub] = titles[panelName] || ['Dashboard', ''];
  const titleEl = document.getElementById('headerTitle');
  const subEl = document.getElementById('headerBreadcrumb');
  if (titleEl) titleEl.textContent = title;
  if (subEl) subEl.textContent = sub;

  // Lazy load panel data
  if (panelName === 'dashboard') loadDashboard();
  else if (panelName === 'profile') loadProfileForm();
  else if (panelName === 'resume') loadResume();
  else if (panelName === 'applications') loadApplications();
  else if (panelName === 'saved') loadSavedJobs();
  else if (panelName === 'interviews') loadInterviews();
  else if (panelName === 'messages') loadConversations();
  else if (panelName === 'learning') loadLearningHub();
  else if (panelName === 'assessments') loadAssessments();
  else if (panelName === 'settings') loadSettings();

  closeDashSidebar();
}

// ── SIDEBAR MOBILE ───────────────────────────────
function openDashSidebar() {
  document.getElementById('dashSidebar').classList.add('open');
  document.getElementById('mobileOverlay').classList.add('active');
}
function closeDashSidebar() {
  document.getElementById('dashSidebar').classList.remove('open');
  document.getElementById('mobileOverlay').classList.remove('active');
}

// ── DARK MODE ────────────────────────────────────
function toggleDarkMode() {
  // Disabled as per user request to remove dark mode logic
}

function initDarkMode() {
  document.body.classList.remove('dark-mode');
}

// ── API HELPER ───────────────────────────────────
function fetchAPI(url, opts = {}) {
  const token = getToken();
  return fetch(url, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      ...(opts.headers || {})
    }
  });
}

// ── RENDER HELPERS ───────────────────────────────
function renderPills(containerId, value) {
  const el = document.getElementById(containerId);
  if (!el) return;
  el.innerHTML = '';
  value.split(',').map(s => s.trim()).filter(Boolean).forEach(item => {
    const span = document.createElement('span');
    span.className = 'pill-tag';
    span.textContent = item;
    el.appendChild(span);
  });
}

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return mins + 'm ago';
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return hrs + 'h ago';
  const days = Math.floor(hrs / 24);
  if (days < 7) return days + 'd ago';
  return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatTime(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

// ══════════════════════════════════════════════════
// PANEL 1: DASHBOARD
// ══════════════════════════════════════════════════
async function loadDashboard() {
  try {
    const res = await fetchAPI('/api/seeker/dashboard');
    if (!res.ok) throw new Error();
    dashboardData = await res.json();

    // Update KPIs
    const elComp = document.getElementById('kpi-completion'); if (elComp) elComp.textContent = dashboardData.profileCompletion + '%';
    const elAts = document.getElementById('kpi-ats'); if (elAts) elAts.textContent = dashboardData.atsScore || 0;
    const elApps = document.getElementById('kpi-applications'); if (elApps) elApps.textContent = dashboardData.totalApplications;
    const elShort = document.getElementById('kpi-shortlisted'); if (elShort) elShort.textContent = dashboardData.shortlisted;
    const elIv = document.getElementById('kpi-interviews'); if (elIv) elIv.textContent = dashboardData.interviews;
    const elViews = document.getElementById('kpi-views'); if (elViews) elViews.textContent = dashboardData.profileViews;
    const elSaved = document.getElementById('kpi-saved'); if (elSaved) elSaved.textContent = dashboardData.savedJobs;
    const elMatch = document.getElementById('kpi-match'); if (elMatch) elMatch.textContent = dashboardData.jobMatch + '%';

    // Update sidebar badges
    if (dashboardData.totalApplications > 0) {
      const b = document.getElementById('sb-apps-count');
      if (b) {
        b.textContent = dashboardData.totalApplications;
        b.style.display = '';
      }
    }
    if (dashboardData.interviews > 0) {
      const b = document.getElementById('sb-iv-count');
      if (b) {
        b.textContent = dashboardData.interviews;
        b.style.display = '';
      }
    }

    // KPI trends
    if (dashboardData.totalApplications > 0) {
      const trend = document.getElementById('kpi-apps-trend');
      if (trend) {
        trend.innerHTML = '↑ ' + dashboardData.totalApplications + ' applied';
        trend.className = 'kpi-trend up';
      }
    }

    // Render activity feed
    const actDiv = document.getElementById('dashActivity');
    if (dashboardData.recentActivity && dashboardData.recentActivity.length) {
      actDiv.innerHTML = dashboardData.recentActivity.map(a => `
        <div class="activity-item">
          <div class="activity-icon">${a.icon}</div>
          <span class="activity-text">${a.title}</span>
          <span class="activity-time">${timeAgo(a.time)}</span>
        </div>
      `).join('');
    } else {
      actDiv.innerHTML = '<div class="empty-state" style="padding:1.5rem"><p>No recent activity</p></div>';
    }

    // Load recommended jobs
    loadDashboardJobs();
  } catch (e) {
    console.error('Dashboard load error:', e);
  }
}

async function loadDashboardJobs() {
  try {
    const res = await fetchAPI('/api/jobs/recommendations');
    if (!res.ok) return;
    const data = await res.json();
    const allRecommendations = data.jobs || [];
    const isPremium = data.isPremium || false;
    
    // Store in global variable
    window.recommendedJobsList = allRecommendations;
    
    // Render the filters UI container
    renderRecommendationsContainer(isPremium);
  } catch (e) {
    console.error('Jobs load error:', e);
  }
}

function renderRecommendationsContainer(isPremium) {
  const container = document.getElementById('dashRecJobs');
  if (!container) return;
  
  container.innerHTML = `
    <!-- Filter Bar -->
    <div class="rec-filters-bar" style="display: flex; flex-wrap: wrap; gap: 0.75rem; margin-bottom: 1rem; padding-bottom: 1rem; border-bottom: 1px solid var(--dash-border); width: 100%;">
      <div style="flex: 1; min-width: 150px;">
        <input type="text" id="rec-filter-loc" placeholder="📍 Filter by Location..." oninput="applyRecFilters(${isPremium})" style="width: 100%; padding: 0.45rem 0.75rem; border: 1px solid var(--dash-border); border-radius: 8px; font-size: 0.8rem; background: var(--dash-surface-2); color: var(--dash-text); outline: none;">
      </div>
      <div style="min-width: 120px;">
        <select id="rec-filter-type" onchange="applyRecFilters(${isPremium})" style="width: 100%; padding: 0.45rem 0.75rem; border: 1px solid var(--dash-border); border-radius: 8px; font-size: 0.8rem; background: var(--dash-surface-2); color: var(--dash-text); outline: none;">
          <option value="">💼 All Types</option>
          <option value="full-time">Full-Time</option>
          <option value="part-time">Part-Time</option>
          <option value="contract">Contract</option>
          <option value="internship">Internship</option>
        </select>
      </div>
      <div style="min-width: 120px;">
        <select id="rec-filter-time" onchange="applyRecFilters(${isPremium})" style="width: 100%; padding: 0.45rem 0.75rem; border: 1px solid var(--dash-border); border-radius: 8px; font-size: 0.8rem; background: var(--dash-surface-2); color: var(--dash-text); outline: none;">
          <option value="">📅 All Dates</option>
          <option value="24h">Past 24 hours</option>
          <option value="week">Past week</option>
          <option value="month">Past month</option>
        </select>
      </div>
    </div>
    <!-- Jobs List -->
    <div id="recJobsListContainer" style="display: flex; flex-direction: column; gap: 1rem; width: 100%;">
      <!-- Jobs will render here dynamically -->
    </div>
  `;

  applyRecFilters(isPremium);
}

window.applyRecFilters = function(isPremium = false) {
  const locVal = document.getElementById('rec-filter-loc')?.value.toLowerCase().trim() || '';
  const typeVal = document.getElementById('rec-filter-type')?.value.toLowerCase() || '';
  const timeVal = document.getElementById('rec-filter-time')?.value || '';

  let filtered = window.recommendedJobsList || [];

  // 1. Filter by location
  if (locVal) {
    filtered = filtered.filter(j => (j.location || '').toLowerCase().includes(locVal));
  }

  // 2. Filter by type
  if (typeVal) {
    filtered = filtered.filter(j => (j.type || '').toLowerCase().includes(typeVal));
  }

  // 3. Filter by posted time
  if (timeVal) {
    const now = Date.now();
    filtered = filtered.filter(j => {
      if (!j.createdAt && !j.posted) return true;
      const timestamp = j.createdAt ? Date.parse(j.createdAt) : 0;
      let diffDays = 999;
      if (timestamp) {
        diffDays = (now - timestamp) / (1000 * 60 * 60 * 24);
      } else if (j.posted) {
        const match = j.posted.match(/(\d+)\s*d\s*ago/i);
        if (match) diffDays = parseInt(match[1]);
        else if (j.posted.toLowerCase().includes('today')) diffDays = 0;
        else if (j.posted.toLowerCase().includes('recently')) diffDays = 2;
      }
      
      if (timeVal === '24h') return diffDays <= 1;
      if (timeVal === 'week') return diffDays <= 7;
      if (timeVal === 'month') return diffDays <= 30;
      return true;
    });
  }

  const listContainer = document.getElementById('recJobsListContainer');
  if (!listContainer) return;

  if (filtered.length === 0) {
    listContainer.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🔍</div><p>No matching jobs found. Try adjusting filters.</p></div>';
    return;
  }

  listContainer.innerHTML = filtered.map(job => {
    const sourceTag = job.source === 'jsearch' ? 'External' : 'JobSync';
    const sourceColor = job.source === 'jsearch' ? 'rgba(99, 102, 241, 0.1)' : 'rgba(16, 185, 129, 0.1)';
    const sourceTextColor = job.source === 'jsearch' ? 'var(--dash-primary)' : 'var(--dash-green)';

    if (job.gated) {
      return `
        <div class="job-card" style="position: relative; overflow: hidden; border: 1px solid var(--dash-border); border-radius: 12px; padding: 1.25rem; background: var(--dash-surface);">
          <!-- Blur Overlay -->
          <div style="position: absolute; inset: 0; background: rgba(15, 23, 42, 0.7); backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px); z-index: 10; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 1.5rem; text-align: center;">
            <div style="font-size: 1.5rem; margin-bottom: 0.5rem;">🔒</div>
            <div style="font-size: 0.82rem; font-weight: 700; color: #fff; margin-bottom: 0.5rem;">Unlock 10+ More AI Matches</div>
            <a href="pricing.html" class="btn btn-primary" style="padding: 0.35rem 0.85rem; font-size: 0.75rem; text-decoration: none; border-radius: 6px; font-weight: 600; background: var(--dash-primary); border: none; color: #fff;">Upgrade to Pro</a>
          </div>
          
          <!-- Blurred Card Content -->
          <div style="filter: blur(3px); user-select: none; pointer-events: none; opacity: 0.4;">
            <div class="job-card-top" style="display: flex; justify-content: space-between; align-items: center; width: 100%;">
              <div style="display: flex; align-items: center; gap: 0.75rem;">
                <div class="job-card-logo">J</div>
                <div>
                  <div class="job-card-title" style="margin: 0; font-size: 0.95rem; font-weight: 700;">${job.title}</div>
                  <div class="job-card-company" style="font-size: 0.82rem; color: var(--dash-text-2);">${job.company}</div>
                </div>
              </div>
              <span style="font-size: 0.72rem; color: var(--dash-text-3); font-weight: 500;">${job.posted}</span>
            </div>
            
            <div class="job-card-meta" style="display: flex; flex-wrap: wrap; gap: 0.75rem; font-size: 0.78rem; color: var(--dash-text-3); margin-top: 0.5rem;">
              <span>📍 ${job.location}</span>
              <span>💰 ${job.salary}</span>
              <span>💼 ${job.type}</span>
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="job-card" style="display: flex; flex-direction: column; gap: 0.75rem; border: 1px solid var(--dash-border); border-radius: 12px; padding: 1.25rem; background: var(--dash-surface);">
        <div class="job-card-top" style="display: flex; justify-content: space-between; align-items: center; width: 100%;">
          <div style="display: flex; align-items: center; gap: 0.75rem;">
            <div class="job-card-logo">${job.companyLogo ? `<img src="${job.companyLogo}" alt="" style="width:100%; height:100%; object-fit:contain;">` : (job.company || 'J').charAt(0)}</div>
            <div>
              <div class="job-card-title" style="margin: 0; font-size: 0.95rem; font-weight: 700;">${job.title}</div>
              <div class="job-card-company" style="font-size: 0.82rem; color: var(--dash-text-2);">${job.company || 'Unknown'}</div>
            </div>
          </div>
          <span style="font-size: 0.72rem; color: var(--dash-text-3); font-weight: 500;">${job.posted || 'Recently'}</span>
        </div>
        
        <div class="job-card-meta" style="display: flex; flex-wrap: wrap; gap: 0.75rem; font-size: 0.78rem; color: var(--dash-text-3);">
          <span>📍 ${job.location || 'Remote'}</span>
          <span>💰 ${job.salary || 'Competitive'}</span>
          <span>💼 ${job.type || 'Full-time'}</span>
          <span style="background: ${sourceColor}; color: ${sourceTextColor}; padding: 0.1rem 0.4rem; border-radius: 4px; font-weight: 600; font-size: 0.7
rem;">${sourceTag}</span>
        </div>

        <div style="background: rgba(99, 102, 241, 0.04); border: 1px solid rgba(99, 102, 241, 0.1); border-radius: 8px; padding: 0.5rem 0.75rem; font-size: 0.78rem; color: var(--dash-text-2); line-height: 1.45;">
          ✨ <strong>AI Match (${job.matchScore}%):</strong> ${job.whyMatch}
        </div>

        <div class="job-card-actions" style="display: flex; justify-content: flex-end; margin-top: 0.25rem;">
          <a href="${job.applyLink}" target="_blank" class="btn btn-primary" style="padding: 0.35rem 0.85rem; font-size: 0.75rem; text-decoration: none; border-radius: 6px; background: var(--dash-primary); border: none; color: #fff;">Apply Now</a>
        </div>
      </div>
    `;
  }).join('');
};

// ══════════════════════════════════════════════════
// PANEL 2: PROFILE
// ══════════════════════════════════════════════════
// ── PROFILE STATE MANAGEMENT ──
let localEducation = [];
let localExperience = [];
let localProjects = [];
let selectedSkills = [];
let localAvatarData = ""; // Holds base64 string
let currentUserId = "";

function isShareMode() {
  return false;
}

function shareProfile() {
  if (!currentUserId) {
    alert("Error: User ID not loaded.");
    return;
  }
  const shareUrl = window.location.origin + '/share.html?id=' + currentUserId;
  navigator.clipboard.writeText(shareUrl).then(() => {
    alert("✓ Share link copied to clipboard!");
  }).catch(err => {
    console.error("Failed to copy link: ", err);
    // fallback
    const tempInput = document.createElement("input");
    tempInput.value = shareUrl;
    document.body.appendChild(tempInput);
    tempInput.select();
    document.execCommand("copy");
    document.body.removeChild(tempInput);
    alert("✓ Share link copied to clipboard!");
  });
}

function showProfileEditMode(show) {
  const viewModeEl = document.getElementById('profile-view-mode');
  const editModeEl = document.getElementById('profile-edit-mode');
  if (show) {
    if (viewModeEl) viewModeEl.style.display = 'none';
    if (editModeEl) editModeEl.style.display = 'block';
  } else {
    if (viewModeEl) viewModeEl.style.display = 'block';
    if (editModeEl) editModeEl.style.display = 'none';
    renderProfileCard();
  }
}

// Convert uploaded photo to Base64
function handleProfilePhotoUpload(event) {
  const file = event.target.files[0];
  if (!file) return;

  if (file.size > 2 * 1024 * 1024) {
    alert("Image size should be less than 2MB.");
    event.target.value = "";
    return;
  }

  const reader = new FileReader();
  reader.onload = function(e) {
    localAvatarData = e.target.result;
    document.getElementById('edit-photo-url').value = localAvatarData;
    document.getElementById('profile-photo-preview').src = localAvatarData;
  };
  reader.readAsDataURL(file);
}

async function loadProfileForm() {
  try {
    const res = await fetchAPI('/api/profile');
    if (!res.ok) return;
    const data = await res.json();
    const profile = data.profile || {};
    userProfile = profile;

    // Load simple fields
    document.getElementById('edit-phone').value = profile.personalDetails?.phone || '';
    document.getElementById('edit-photo-url').value = profile.personalDetails?.avatarUrl || '';
    localAvatarData = profile.personalDetails?.avatarUrl || '';
    document.getElementById('profile-photo-preview').src = localAvatarData || 'https://via.placeholder.com/150';
    document.getElementById('edit-portfolio').value = profile.portfolioLinks?.[0] || '';
    document.getElementById('edit-summary').value = profile.personalDetails?.summary || '';
    document.getElementById('edit-designation').value = profile.personalDetails?.designation || '';
    document.getElementById('edit-location').value = profile.personalDetails?.location || '';
    document.getElementById('edit-headline').value = profile.personalDetails?.headline || '';
    document.getElementById('edit-linkedin').value = profile.personalDetails?.linkedin || '';
    document.getElementById('edit-github').value = profile.personalDetails?.github || '';
    document.getElementById('edit-languages').value = (profile.languages || []).join(', ');
    document.getElementById('edit-achievements').value = profile.achievements || '';

    // Load certifications
    const certsVal = (profile.certifications || []).join(', ');
    document.getElementById('edit-certs').value = certsVal;
    renderPills('certs-pills', certsVal);

    // Load structured list data
    localEducation = Array.isArray(profile.educationList) ? profile.educationList : 
                     (profile.education ? [{ degree: typeof profile.education === 'string' ? profile.education : (profile.education.degree || 'Degree'), university: typeof profile.education === 'string' ? '' : (profile.education.university || '') }] : []);
    
    localExperience = Array.isArray(profile.experienceList) ? profile.experienceList : 
                      (profile.experience ? [{ company: typeof profile.experience === 'string' ? 'Previous Company' : (profile.experience.company || ''), title: typeof profile.experience === 'string' ? profile.experience : (profile.experience.role || ''), location: '', employmentType: 'Full-time', description: '' }] : []);

    localProjects = Array.isArray(profile.projectsList) ? profile.projectsList : [];
    
    selectedSkills = Array.isArray(profile.skills) ? profile.skills : [];

    // Render structured components
    renderEducationList();
    renderExperienceList();
    renderProjectsList();
    renderSkillsSelector();

    // Get user credentials
    const meRes = await fetchAPI('/api/auth/me');
    if (meRes.ok) {
      const meData = await meRes.json();
      currentUserId = meData.user.id;
      document.getElementById('edit-name').value = meData.user.name || '';
      document.getElementById('edit-email').value = meData.user.email || '';
    }

    // Default to show view mode profile card
    showProfileEditMode(false);

    // Render resume status if exists
    updateProfileResumeStatus();
  } catch (e) {
    console.error('Profile load error:', e);
  }
}

// ── RENDER PROFILE CARD (VIEW MODE) ──
function renderProfileCard() {
  const container = document.getElementById('profile-view-mode');
  if (!container) return;

  const personal = userProfile.personalDetails || {};
  const photo = personal.avatarUrl || 'https://via.placeholder.com/150';
  const isShare = isShareMode();
  const name = isShare ? (personal.name || 'User Name') : (document.getElementById('edit-name')?.value || personal.name || 'User Name');
  const headline = personal.headline || 'Professional Headline';
  const designation = personal.designation || 'Designation';
  const location = personal.location || 'Location Not Specified';
  const summary = personal.summary || 'No professional summary provided yet.';
  const email = isShare ? (personal.email || '') : (document.getElementById('edit-email')?.value || userProfile.personalDetails?.email || '');

  const skillsHtml = (userProfile.skills || []).map(skill => `
    <span style="background: rgba(99, 102, 241, 0.08); border: 1px solid rgba(99, 102, 241, 0.15); color: var(--dash-primary); font-size: 0.75rem; font-weight: 600; padding: 0.35rem 0.85rem; border-radius: 20px;">${skill}</span>
  `).join('');

  const educationHtml = (userProfile.educationList || []).map(edu => `
    <div style="position: relative; padding-left: 1.5rem; border-left: 2px solid var(--dash-border); padding-bottom: 0.75rem;">
      <div style="position: absolute; left: -6px; top: 4px; width: 10px; height: 10px; border-radius: 50%; background: var(--dash-primary); border: 2px solid var(--dash-surface);"></div>
      <h4 style="margin: 0; font-size: 0.95rem; font-weight: 700; color: var(--dash-text);">${edu.degree}</h4>
      <div style="font-size: 0.82rem; color: var(--dash-text-2); font-weight: 600; margin-top: 0.2rem;">🏢 ${edu.university} ${edu.specialization ? `• ${edu.specialization}` : ''}</div>
      <div style="font-size: 0.78rem; color: var(--dash-text-3); margin-top: 0.2rem; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 0.5rem;">
        <span>📅 ${edu.startDate || ''} — ${edu.endDate || 'Present'}</span>
        ${edu.grade ? `<span style="font-weight: 600; color: var(--dash-primary);">Grade: ${edu.grade}</span>` : ''}
      </div>
    </div>
  `).join('');

  const experienceHtml = (userProfile.experienceList || []).map(exp => `
    <div style="position: relative; padding-left: 1.5rem; border-left: 2px solid var(--dash-border); padding-bottom: 1rem;">
      <div style="position: absolute; left: -6px; top: 4px; width: 10px; height: 10px; border-radius: 50%; background: var(--dash-green); border: 2px solid var(--dash-surface);"></div>
      <h4 style="margin: 0; font-size: 0.95rem; font-weight: 700; color: var(--dash-text);">${exp.title}</h4>
      <div style="font-size: 0.82rem; color: var(--dash-text-2); font-weight: 600; margin-top: 0.2rem;">🏢 ${exp.company} • ${exp.employmentType || 'Full-time'} ${exp.location ? `• 📍 ${exp.location}` : ''}</div>
      <div style="font-size: 0.78rem; color: var(--dash-text-3); margin-top: 0.2rem;">📅 ${exp.startDate || ''} — ${exp.currentlyWorking ? 'Present' : (exp.endDate || '')}</div>
      ${exp.description ? `<p style="font-size: 0.82rem; color: var(--dash-text-2); line-height: 1.5; margin: 0.5rem 0 0; white-space: pre-wrap;">${exp.description}</p>` : ''}
      ${exp.skillsUsed ? `<div style="display: flex; flex-wrap: wrap; gap: 0.35rem; margin-top: 0.5rem;">
        ${exp.skillsUsed.split(',').map(s => `<span style="font-size: 0.7rem; font-weight: 600; color: var(--dash-green); background: rgba(16, 185, 129, 0.08); padding: 0.2rem 0.5rem; border-radius: 4px; border: 1px solid rgba(16, 185, 129, 0.15);">${s.trim()}</span>`).join('')}
      </div>` : ''}
    </div>
  `).join('');

  const projectsHtml = (userProfile.projectsList || []).map(proj => `
    <div style="border: 1px solid var(--dash-border); padding: 1.25rem; border-radius: 12px; background: var(--dash-surface-2); display: flex; flex-direction: column; gap: 0.5rem;">
      <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 0.5rem;">
        <h4 style="margin: 0; font-size: 1rem; font-weight: 700; color: var(--dash-text);">${proj.name}</h4>
        ${proj.duration ? `<span style="font-size: 0.75rem; color: var(--dash-text-3); font-weight: 600;">⏱️ ${proj.duration}</span>` : ''}
      </div>
      ${proj.techStack ? `<div style="display: flex; flex-wrap: wrap; gap: 0.35rem;">
        ${proj.techStack.split(',').map(t => `<span style="font-size: 0.7rem; font-weight: 600; color: var(--dash-primary); background: rgba(99, 102, 241, 0.08); padding: 0.2rem 0.5rem; border-radius: 4px; border: 1px solid rgba(99, 102, 241, 0.15);">${t.trim()}</span>`).join('')}
      </div>` : ''}
      ${proj.description ? `<p style="font-size: 0.82rem; color: var(--dash-text-2); line-height: 1.5; margin: 0.25rem 0 0; white-space: pre-wrap;">${proj.description}</p>` : ''}
      <div style="display: flex; gap: 1rem; font-size: 0.8rem; margin-top: 0.5rem;">
        ${proj.gitLink ? `<a href="${proj.gitLink}" target="_blank" style="color: var(--dash-primary); font-weight: 600; text-decoration: none; display: inline-flex; align-items: center; gap: 0.25rem;">💻 GitHub</a>` : ''}
        ${proj.liveUrl ? `<a href="${proj.liveUrl}" target="_blank" style="color: var(--dash-green); font-weight: 600; text-decoration: none; display: inline-flex; align-items: center; gap: 0.25rem;">🚀 Live Preview</a>` : ''}
      </div>
    </div>
  `).join('');

  container.innerHTML = `
    <!-- Professional Profile Layout -->
    <div style="max-width: 1000px; margin: 0 auto; font-family: 'DM Sans', sans-serif; color: var(--dash-text);">
      <style>
        @media (max-width: 768px) {
          .profile-details-grid {
            grid-template-columns: 1fr !important;
            gap: 2rem !important;
            padding: 1.5rem 1rem !important;
          }
          .profile-details-grid > div:last-child {
            border-left: none !important;
            padding-left: 0 !important;
            border-top: 1px solid var(--dash-border) !important;
            padding-top: 2rem !important;
          }
        }
      </style>
      <div style="display: grid; grid-template-columns: 1fr; gap: 2rem; align-items: start; background: transparent;">
        
        <!-- Main Card Wrapper -->
        <div class="dash-card" style="padding: 0; border-radius: 16px; overflow: hidden; border: 1px solid var(--dash-border); box-shadow: 0 4px 20px rgba(0,0,0,0.03); background: var(--dash-surface);">
          
          <!-- Banner Header Background -->
          <div style="height: 120px; background: linear-gradient(135deg, rgba(99, 102, 241, 0.15) 0%, rgba(16, 185, 129, 0.1) 100%); position: relative;"></div>
          
          <!-- Profile Header Info -->
          <div style="padding: 0 2rem 2rem; position: relative;">
            
            <!-- Avatar positioned over the banner border -->
            <div style="display: flex; justify-content: space-between; align-items: flex-end; flex-wrap: wrap; margin-top: -60px; margin-bottom: 1.5rem; gap: 1.5rem;">
              <div style="width: 120px; height: 120px; border-radius: 50%; border: 4px solid var(--dash-surface); overflow: hidden; background: var(--dash-surface-2); box-shadow: 0 4px 12px rgba(0,0,0,0.08);">
                <img src="${photo}" alt="Avatar" style="width: 100%; height: 100%; object-fit: cover;">
              </div>
              
              <!-- Action Buttons (Edit / Share) -->
              ${isShareMode() ? '' : `
              <div style="display: flex; gap: 0.75rem; margin-bottom: 0.5rem;">
                <button class="btn-outline" onclick="shareProfile()" style="padding: 0.55rem 1.25rem; font-size: 0.82rem; font-weight: 700; width: auto; margin: 0; border-radius: 8px; display: inline-flex; align-items: center; gap: 0.4rem; height: 38px;">
                  <span>🔗</span> Share Profile
                </button>
                <button class="btn-primary" onclick="showProfileEditMode(true)" style="padding: 0.55rem 1.25rem; font-size: 0.82rem; font-weight: 700; width: auto; margin: 0; border-radius: 8px; display: inline-flex; align-items: center; gap: 0.4rem; height: 38px;">
                  <span>✏️</span> Edit Profile
                </button>
              </div>
              `}
            </div>

            <!-- Name and Title -->
            <div style="margin-bottom: 1.5rem;">
              <h2 style="margin: 0; font-size: 1.8rem; font-weight: 800; color: var(--dash-text); letter-spacing: -0.02em;">${name}</h2>
              <div style="font-size: 1.05rem; font-weight: 600; color: var(--dash-primary); margin-top: 0.25rem;">${headline}</div>
              
              <div style="display: flex; flex-wrap: wrap; gap: 1rem; margin-top: 0.75rem; font-size: 0.82rem; color: var(--dash-text-3); font-weight: 500;">
                <span>📍 ${location}</span>
                <span>•</span>
                <span>🎓 ${designation}</span>
              </div>
            </div>

            <!-- Contact & Social Details Bar -->
            <div style="display: flex; gap: 1rem; flex-wrap: wrap; padding: 1rem 1.25rem; background: var(--dash-surface-2); border-radius: 12px; border: 1px solid var(--dash-border); font-size: 0.82rem; color: var(--dash-text-2);">
              ${email ? `<div style="display: flex; align-items: center; gap: 0.5rem;">📧 <a href="mailto:${email}" style="color: inherit; text-decoration: none; font-weight: 600;">${email}</a></div>` : ''}
              ${personal.phone ? `<div style="display: flex; align-items: center; gap: 0.5rem;">📞 <span style="font-weight: 600;">${personal.phone}</span></div>` : ''}
              ${userProfile.portfolioLinks?.[0] ? `<div style="display: flex; align-items: center; gap: 0.5rem;">🌐 <a href="${userProfile.portfolioLinks[0]}" target="_blank" style="color: inherit; text-decoration: none; font-weight: 600; border-bottom: 1px solid var(--dash-border);">Portfolio</a></div>` : ''}
              ${personal.linkedin ? `<div style="display: flex; align-items: center; gap: 0.5rem;">🔗 <a href="${personal.linkedin}" target="_blank" style="color: var(--dash-primary); text-decoration: none; font-weight: 600;">LinkedIn</a></div>` : ''}
              ${personal.github ? `<div style="display: flex; align-items: center; gap: 0.5rem;">💻 <a href="${personal.github}" target="_blank" style="color: var(--dash-text); text-decoration: none; font-weight: 600;">GitHub</a></div>` : ''}
            </div>

          </div>

          <!-- Divider -->
          <div style="height: 1px; background: var(--dash-border);"></div>

          <!-- Two Column Layout Content -->
          <div class="profile-details-grid" style="display: grid; grid-template-columns: 2fr 1fr; gap: 2.5rem; padding: 2.5rem 2rem;">
            
            <!-- Left Column: Main Timeline Info -->
            <div style="display: flex; flex-direction: column; gap: 2.5rem;">
              
              <!-- About Me -->
              <div>
                <h3 style="margin: 0 0 1rem; font-size: 1.1rem; font-weight: 800; color: var(--dash-text); text-transform: uppercase; letter-spacing: 0.05em; display: flex; align-items: center; gap: 0.5rem;">
                  <span>👤</span> About Me
                </h3>
                <p style="font-size: 0.9rem; color: var(--dash-text-2); line-height: 1.6; margin: 0; white-space: pre-wrap;">${summary}</p>
              </div>

              <!-- Work Experience -->
              <div>
                <h3 style="margin: 0 0 1.5rem; font-size: 1.1rem; font-weight: 800; color: var(--dash-text); text-transform: uppercase; letter-spacing: 0.05em; display: flex; align-items: center; gap: 0.5rem;">
                  <span>💼</span> Professional Experience
                </h3>
                <div style="display: flex; flex-direction: column; gap: 1.5rem;">
                  ${experienceHtml || '<div style="font-size: 0.85rem; color: var(--dash-text-3); font-style: italic;">No work experience specified.</div>'}
                </div>
              </div>

              <!-- Education -->
              <div>
                <h3 style="margin: 0 0 1.5rem; font-size: 1.1rem; font-weight: 800; color: var(--dash-text); text-transform: uppercase; letter-spacing: 0.05em; display: flex; align-items: center; gap: 0.5rem;">
                  <span>🎓</span> Academic Credentials
                </h3>
                <div style="display: flex; flex-direction: column; gap: 1.25rem;">
                  ${educationHtml || '<div style="font-size: 0.85rem; color: var(--dash-text-3); font-style: italic;">No academic credentials specified.</div>'}
                </div>
              </div>

              <!-- Projects -->
              <div>
                <h3 style="margin: 0 0 1.25rem; font-size: 1.1rem; font-weight: 800; color: var(--dash-text); text-transform: uppercase; letter-spacing: 0.05em; display: flex; align-items: center; gap: 0.5rem;">
                  <span>🚀</span> Featured Projects
                </h3>
                <div style="display: flex; flex-direction: column; gap: 1rem;">
                  ${projectsHtml || '<div style="font-size: 0.85rem; color: var(--dash-text-3); font-style: italic;">No projects specified.</div>'}
                </div>
              </div>

            </div>

            <!-- Right Column: Sidebar Info (Skills, Languages, Certifications, Achievements) -->
            <div style="display: flex; flex-direction: column; gap: 2.5rem; border-left: 1px solid var(--dash-border); padding-left: 2rem;">
              
              <!-- Skills -->
              <div>
                <h3 style="margin: 0 0 1rem; font-size: 1rem; font-weight: 800; color: var(--dash-text); text-transform: uppercase; letter-spacing: 0.05em; display: flex; align-items: center; gap: 0.5rem;">
                  <span>🛠️</span> Core Skills
                </h3>
                <div style="display: flex; flex-wrap: wrap; gap: 0.5rem;">
                  ${skillsHtml || '<span style="font-size: 0.82rem; color: var(--dash-text-3); font-style: italic;">No skills specified yet.</span>'}
                </div>
              </div>

              <!-- Certifications -->
              <div>
                <h3 style="margin: 0 0 1rem; font-size: 1rem; font-weight: 800; color: var(--dash-text); text-transform: uppercase; letter-spacing: 0.05em; display: flex; align-items: center; gap: 0.5rem;">
                  <span>🎖️</span> Certifications
                </h3>
                <div style="display: flex; flex-direction: column; gap: 0.5rem;">
                  ${(userProfile.certifications || []).map(cert => `
                    <div style="font-size: 0.85rem; color: var(--dash-text-2); font-weight: 600; padding: 0.5rem 0.75rem; background: var(--dash-surface-2); border-radius: 8px; border: 1px solid var(--dash-border);">🏅 ${cert}</div>
                  `).join('') || '<div style="font-size: 0.82rem; color: var(--dash-text-3); font-style: italic;">No certifications specified.</div>'}
                </div>
              </div>

              <!-- Languages -->
              <div>
                <h3 style="margin: 0 0 1rem; font-size: 1rem; font-weight: 800; color: var(--dash-text); text-transform: uppercase; letter-spacing: 0.05em; display: flex; align-items: center; gap: 0.5rem;">
                  <span>🌐</span> Languages
                </h3>
                <div style="display: flex; flex-wrap: wrap; gap: 0.5rem;">
                  ${(userProfile.languages || []).map(lang => `
                    <span style="font-size: 0.82rem; color: var(--dash-text-2); font-weight: 600; padding: 0.35rem 0.75rem; background: var(--dash-surface-2); border-radius: 20px; border: 1px solid var(--dash-border);">${lang}</span>
                  `).join('') || '<span style="font-size: 0.82rem; color: var(--dash-text-3); font-style: italic;">English</span>'}
                </div>
              </div>

              <!-- Achievements -->
              <div>
                <h3 style="margin: 0 0 1rem; font-size: 1rem; font-weight: 800; color: var(--dash-text); text-transform: uppercase; letter-spacing: 0.05em; display: flex; align-items: center; gap: 0.5rem;">
                  <span>🏆</span> Achievements
                </h3>
                <p style="font-size: 0.85rem; color: var(--dash-text-2); line-height: 1.5; margin: 0; white-space: pre-wrap;">${userProfile.achievements || 'No achievements added yet.'}</p>
              </div>

            </div>

          </div>

        </div>

      </div>
    </div>
  `;
}

// ── RENDER DYNAMIC LISTS (EDIT MODE) ──
function renderEducationList() {
  const container = document.getElementById('education-list');
  if (!container) return;
  if (localEducation.length === 0) {
    container.innerHTML = '<div style="font-size:0.8rem; color:var(--dash-text-3); font-style:italic;">No education details added yet.</div>';
    return;
  }
  container.innerHTML = localEducation.map((edu, idx) => `
    <div style="background:var(--dash-surface); border:1px solid var(--dash-border); padding:0.75rem 1rem; border-radius:var(--dash-radius-sm); display:flex; justify-content:space-between; align-items:center;">
      <div>
        <h5 style="margin:0 0 0.2rem; font-weight:700; color:var(--dash-text);">${edu.degree}</h5>
        <div style="font-size:0.75rem; color:var(--dash-text-3);">
          🏢 ${edu.university} ${edu.specialization ? `• ${edu.specialization}` : ''}
          ${edu.grade ? `• Grade: ${edu.grade}` : ''}
          ${edu.startDate || edu.endDate ? `(${edu.startDate || ''} to ${edu.endDate || 'Present'})` : ''}
        </div>
      </div>
      <button class="btn btn-outline" type="button" onclick="deleteEducationItem(${idx})" style="padding:0.3rem 0.6rem; font-size:0.72rem; color:var(--dash-red); width:auto; margin:0;">✕ Remove</button>
    </div>
  `).join('');
}

function renderExperienceList() {
  const container = document.getElementById('experience-list');
  if (!container) return;
  if (localExperience.length === 0) {
    container.innerHTML = '<div style="font-size:0.8rem; color:var(--dash-text-3); font-style:italic;">No experience entries added yet.</div>';
    return;
  }
  container.innerHTML = localExperience.map((exp, idx) => `
    <div style="background:var(--dash-surface); border:1px solid var(--dash-border); padding:0.75rem 1rem; border-radius:var(--dash-radius-sm); display:flex; justify-content:space-between; align-items:flex-start; gap: 1rem;">
      <div style="flex:1;">
        <h5 style="margin:0 0 0.2rem; font-weight:700; color:var(--dash-text);">${exp.title}</h5>
        <div style="font-size:0.75rem; color:var(--dash-text-2); font-weight:600; margin-bottom:0.25rem;">
          💼 ${exp.company} • ${exp.employmentType || 'Full-time'} ${exp.location ? `• 📍 ${exp.location}` : ''}
        </div>
        <div style="font-size:0.72rem; color:var(--dash-text-3); margin-bottom:0.4rem;">
          📅 ${exp.startDate || ''} to ${exp.currentlyWorking ? 'Present' : (exp.endDate || '')}
        </div>
        ${exp.description ? `<p style="font-size:0.78rem; color:var(--dash-text-2); margin:0 0 0.4rem; line-height:1.4; white-space:pre-wrap;">${exp.description}</p>` : ''}
        ${exp.skillsUsed ? `<div style="font-size:0.7rem; color:var(--dash-primary); font-weight:600;">🛠 Skills: ${exp.skillsUsed}</div>` : ''}
      </div>
      <button class="btn btn-outline" type="button" onclick="deleteExperienceItem(${idx})" style="padding:0.3rem 0.6rem; font-size:0.72rem; color:var(--dash-red); width:auto; margin:0; flex-shrink:0;">✕ Remove</button>
    </div>
  `).join('');
}

function renderProjectsList() {
  const container = document.getElementById('projects-list');
  if (!container) return;
  if (localProjects.length === 0) {
    container.innerHTML = '<div style="font-size:0.8rem; color:var(--dash-text-3); font-style:italic;">No projects added yet.</div>';
    return;
  }
  container.innerHTML = localProjects.map((proj, idx) => `
    <div style="background:var(--dash-surface); border:1px solid var(--dash-border); padding:0.75rem 1rem; border-radius:var(--dash-radius-sm); display:flex; justify-content:space-between; align-items:flex-start; gap: 1rem;">
      <div style="flex:1;">
        <h5 style="margin:0 0 0.2rem; font-weight:700; color:var(--dash-text);">${proj.name}</h5>
        <div style="font-size:0.72rem; color:var(--dash-text-3); margin-bottom:0.4rem;">
          🚀 Tech Stack: ${proj.techStack || ''} ${proj.duration ? `• Duration: ${proj.duration}` : ''}
        </div>
        ${proj.description ? `<p style="font-size:0.78rem; color:var(--dash-text-2); margin:0 0 0.4rem; line-height:1.4; white-space:pre-wrap;">${proj.description}</p>` : ''}
        <div style="display:flex; gap:0.75rem; font-size:0.72rem;">
          ${proj.gitLink ? `<a href="${proj.gitLink}" target="_blank" style="color:var(--dash-primary); font-weight:600;">🔗 GitHub</a>` : ''}
          ${proj.liveUrl ? `<a href="${proj.liveUrl}" target="_blank" style="color:var(--dash-green); font-weight:600;">🔗 Live URL</a>` : ''}
        </div>
      </div>
      <button class="btn btn-outline" type="button" onclick="deleteProjectItem(${idx})" style="padding:0.3rem 0.6rem; font-size:0.72rem; color:var(--dash-red); width:auto; margin:0; flex-shrink:0;">✕ Remove</button>
    </div>
  `).join('');
}

function renderSkillsSelector() {
  const container = document.getElementById('skills-selector-container');
  if (!container) return;
  container.innerHTML = '';

  if (selectedSkills.length === 0) {
    container.innerHTML = '<div style="font-size:0.8rem; color:var(--dash-text-3); font-style:italic;">No skills added yet. Type a skill and click Add.</div>';
    return;
  }

  selectedSkills.forEach(skill => {
    const tag = document.createElement('span');
    tag.className = 'pill-tag';
    tag.style.cssText = `padding:0.4rem 0.8rem; border-radius:20px; border:1px solid var(--dash-primary); background:rgba(99,102,241,0.1); color:var(--dash-primary); font-weight:700; font-size:0.78rem; display:inline-flex; align-items:center; gap:0.4rem;`;
    tag.innerHTML = `${skill} <span onclick="toggleSkillTag('${skill}')" style="cursor:pointer; color:var(--dash-red); font-weight:800; font-size: 0.85rem;">✕</span>`;
    container.appendChild(tag);
  });
}

// ── ADD / DELETE EVENT HANDLERS ──
function addEducationItem() {
  const degree = document.getElementById('new-edu-degree').value.trim();
  const university = document.getElementById('new-edu-university').value.trim();
  const specialization = document.getElementById('new-edu-spec').value.trim();
  const grade = document.getElementById('new-edu-grade').value.trim();
  const startDate = document.getElementById('new-edu-start').value;
  const endDate = document.getElementById('new-edu-end').value;

  if (!degree || !university) {
    alert("Degree and University/School are required.");
    return;
  }

  localEducation.push({ degree, university, specialization, grade, startDate, endDate });
  renderEducationList();

  // Reset inputs
  document.getElementById('new-edu-degree').value = '';
  document.getElementById('new-edu-university').value = '';
  document.getElementById('new-edu-spec').value = '';
  document.getElementById('new-edu-grade').value = '';
  document.getElementById('new-edu-start').value = '';
  document.getElementById('new-edu-end').value = '';
}

function deleteEducationItem(idx) {
  localEducation.splice(idx, 1);
  renderEducationList();
}

function addExperienceItem() {
  const company = document.getElementById('new-exp-company').value.trim();
  const title = document.getElementById('new-exp-role').value.trim();
  const location = document.getElementById('new-exp-loc').value.trim();
  const employmentType = document.getElementById('new-exp-type').value;
  const startDate = document.getElementById('new-exp-start').value;
  const endDate = document.getElementById('new-exp-end').value;
  const currentlyWorking = document.getElementById('new-exp-current').checked;
  const skillsUsed = document.getElementById('new-exp-skills').value.trim();
  const description = document.getElementById('new-exp-desc').value.trim();

  if (!company || !title) {
    alert("Company Name and Designation/Role are required.");
    return;
  }

  localExperience.push({ company, title, location, employmentType, startDate, endDate, currentlyWorking, skillsUsed, description });
  renderExperienceList();

  // Reset inputs
  document.getElementById('new-exp-company').value = '';
  document.getElementById('new-exp-role').value = '';
  document.getElementById('new-exp-loc').value = '';
  document.getElementById('new-exp-type').value = 'Full-time';
  document.getElementById('new-exp-start').value = '';
  document.getElementById('new-exp-end').value = '';
  document.getElementById('new-exp-current').checked = false;
  document.getElementById('new-exp-end').disabled = false;
  document.getElementById('new-exp-skills').value = '';
  document.getElementById('new-exp-desc').value = '';
}

function deleteExperienceItem(idx) {
  localExperience.splice(idx, 1);
  renderExperienceList();
}

function addProjectItem() {
  const name = document.getElementById('new-proj-name').value.trim();
  const techStack = document.getElementById('new-proj-tech').value.trim();
  const gitLink = document.getElementById('new-proj-git').value.trim();
  const liveUrl = document.getElementById('new-proj-live').value.trim();
  const duration = document.getElementById('new-proj-duration').value.trim();
  const description = document.getElementById('new-proj-desc').value.trim();

  if (!name || !techStack) {
    alert("Project Name and Tech Stack are required.");
    return;
  }

  localProjects.push({ name, techStack, gitLink, liveUrl, duration, description });
  renderProjectsList();

  // Reset inputs
  document.getElementById('new-proj-name').value = '';
  document.getElementById('new-proj-tech').value = '';
  document.getElementById('new-proj-git').value = '';
  document.getElementById('new-proj-live').value = '';
  document.getElementById('new-proj-duration').value = '';
  document.getElementById('new-proj-desc').value = '';
}

function deleteProjectItem(idx) {
  localProjects.splice(idx, 1);
  renderProjectsList();
}

function toggleSkillTag(skill) {
  const idx = selectedSkills.indexOf(skill);
  if (idx > -1) {
    selectedSkills.splice(idx, 1);
  } else {
    selectedSkills.push(skill);
  }
  renderSkillsSelector();
}

function addCustomSkill() {
  const input = document.getElementById('new-skill-input');
  const skill = input.value.trim();
  if (!skill) return;
  if (!selectedSkills.includes(skill)) {
    selectedSkills.push(skill);
  }
  input.value = '';
  renderSkillsSelector();
}

// ── SAVE PROFILE CONTROLLER ──
async function saveProfile() {
  const nameVal = document.getElementById('edit-name').value.trim();
  if (!nameVal) {
    alert("Name is required.");
    return;
  }

  const payload = {
    profile: {
      personalDetails: {
        name: nameVal,
        designation: document.getElementById('edit-designation').value.trim(),
        location: document.getElementById('edit-location').value.trim(),
        phone: document.getElementById('edit-phone').value.trim(),
        summary: document.getElementById('edit-summary').value.trim(),
        headline: document.getElementById('edit-headline').value.trim(),
        linkedin: document.getElementById('edit-linkedin').value.trim(),
        github: document.getElementById('edit-github').value.trim(),
        avatarUrl: localAvatarData
      },
      portfolioLinks: [document.getElementById('edit-portfolio').value.trim()].filter(Boolean),
      skills: selectedSkills,
      certifications: document.getElementById('edit-certs').value.split(',').map(s => s.trim()).filter(Boolean),
      
      // Save lists
      educationList: localEducation,
      experienceList: localExperience,
      projectsList: localProjects,
      
      languages: document.getElementById('edit-languages').value.split(',').map(s => s.trim()).filter(Boolean),
      achievements: document.getElementById('edit-achievements').value.trim(),

      // Retain compatibility fields
      education: localEducation.length > 0 ? `${localEducation[0].degree} from ${localEducation[0].university}` : '',
      experience: localExperience.length > 0 ? `${localExperience[0].title} at ${localExperience[0].company}` : ''
    }
  };

  try {
    const res = await fetchAPI('/api/profile', { method: 'PUT', body: JSON.stringify(payload) });
    if (res.ok) {
      alert('✓ Profile saved successfully!');
      
      // Fetch latest profile state from server response
      const resData = await res.json();
      userProfile = resData.profile || {};
      
      // Re-load sidebar headers
      loadUserHeader();
      
      // Toggle back to View Mode
      showProfileEditMode(false);
    } else {
      const err = await res.json();
      alert('Failed to save profile: ' + (err.error || 'Server error'));
    }
  } catch (e) {
    alert('Failed to save profile.');
  }
}

// ── INTEGRATED AI RESUME GEN ──
async function generateProfileResume() {
  const roleInput = document.getElementById('profile-res-role');
  const companyInput = document.getElementById('profile-res-company');
  const textInput = document.getElementById('profile-res-text');
  const loadEl = document.getElementById('profile-res-load');
  const btnEl = document.getElementById('profile-res-btn');

  const role = (roleInput?.value || '').trim();
  const company = (companyInput?.value || '').trim();
  const uploadText = (textInput?.value || '').trim();

  if (!role) return alert('Please enter your target job role.');

  // Gather details for resume context
  const resumeDetails = `
Name: ${document.getElementById('edit-name').value}
Headline: ${document.getElementById('edit-headline').value}
Summary: ${document.getElementById('edit-summary').value}
Skills: ${selectedSkills.join(', ')}
Education: ${localEducation.map(e => `${e.degree} from ${e.university} (${e.specialization || ''}, ${e.grade || ''})`).join('; ')}
Experience: ${localExperience.map(e => `${e.title} at ${e.company} (${e.startDate} - ${e.endDate || 'Present'}) - ${e.description || ''}`).join('; ')}
Projects: ${localProjects.map(p => `${p.name}: ${p.description} (${p.techStack})`).join('; ')}
Achievements: ${document.getElementById('edit-achievements').value}
  `;

  const inputContext = uploadText ? `${uploadText}\n\nAdditional Profile Context:\n${resumeDetails}` : resumeDetails;

  if (btnEl) btnEl.style.display = 'none';
  if (loadEl) loadEl.style.display = 'flex';

  try {
    const res = await fetchAPI('/api/resume/generate', {
      method: 'POST',
      body: JSON.stringify({
        input: inputContext,
        role,
        mode: 'rewrite',
        company
      })
    });

    if (!res.ok) {
      const errData = await res.json();
      throw new Error(errData.error || errData.message || `HTTP ${res.status}`);
    }

    // Success
    alert('✓ AI Resume generated successfully! You can review or download it under the "Resume Builder" panel.');
    await loadResume();
    updateProfileResumeStatus();
  } catch (err) {
    alert('Resume generation failed: ' + err.message);
  } finally {
    if (btnEl) btnEl.style.display = 'block';
    if (loadEl) loadEl.style.display = 'none';
  }
}

function updateProfileResumeStatus() {
  const statusEl = document.getElementById('profile-resume-status');
  if (!statusEl) return;
  
  fetchAPI('/api/profile')
    .then(r => r.ok ? r.json() : null)
    .then(data => {
      const profile = data?.profile || {};
      if (profile.resumeText && profile.latestResumeRole) {
        statusEl.style.display = 'block';
        statusEl.textContent = `✓ Current Resume: Generated for "${profile.latestResumeRole}" on ${formatDate(profile.latestResumeDate)}`;
      } else {
        statusEl.style.display = 'none';
      }
    }).catch(() => {});
}

// ══════════════════════════════════════════════════
// PANEL 3: RESUME
// ══════════════════════════════════════════════════
async function loadResume() {
  try {
    const res = await fetchAPI('/api/profile');
    if (!res.ok) return;
    const data = await res.json();
    const profile = data.profile || {};

    const rEmpty = document.getElementById('resumeEmpty');
    const rFilled = document.getElementById('resumeFilled');
    const rRole = document.getElementById('resumeRoleBadge');
    const rPrev = document.getElementById('resumePreview');
    const rDate = document.getElementById('resumeDate');

    if (profile.resumeText && profile.latestResumeRole) {
      if (rEmpty) rEmpty.style.display = 'none';
      if (rFilled) rFilled.style.display = '';
      if (rRole) {
        rRole.textContent = '🎯 ' + profile.latestResumeRole;
        rRole.style.display = '';
      }
      if (rPrev) rPrev.textContent = profile.resumeText;
      window._latestResumeText = profile.resumeText;
      if (profile.latestResumeDate && rDate) {
        rDate.textContent = 'Generated ' + formatDate(profile.latestResumeDate) + ' at ' + formatTime(profile.latestResumeDate);
      }
    } else {
      if (rEmpty) rEmpty.style.display = '';
      if (rFilled) rFilled.style.display = 'none';
    }
  } catch (e) { console.error(e); }
}

function toggleResumeExpand() {
  const el = document.getElementById('resumePreview');
  const txt = document.getElementById('resumeToggle');
  resumeExpanded = !resumeExpanded;
  if (el) el.style.maxHeight = resumeExpanded ? 'none' : '200px';
  if (txt) txt.textContent = resumeExpanded ? 'Collapse ↑' : 'View Full Resume ↓';
}

function copyResume() {
  const text = window._latestResumeText || '';
  navigator.clipboard.writeText(text).then(() => alert('✓ Copied to clipboard!'));
}

function downloadResume(explicitFormat) {
  const text = window._latestResumeText || '';
  if (!text) {
    alert("No resume text found to download.");
    return;
  }
  const targetFormat = explicitFormat || localStorage.getItem('last_uploaded_resume_ext') || 'pdf';
  const lastName = localStorage.getItem('last_uploaded_resume_name') || 'my-resume.txt';
  let downloadName = 'my-resume.txt';

  if (targetFormat === 'pdf') {
    downloadName = lastName.replace(/\.[^/.]+$/, "") + '-download.pdf';
    
    const parsed = parseResumeText(text);
    const html = renderResumeHTML(parsed, window._selectedTemplate || 'modern', text);
    
    const wrapper = document.createElement('div');
    wrapper.style.cssText = "position: absolute; left: 0; top: 0; width: 0; height: 0; overflow: hidden; z-index: -1000;";
    
    const element = document.createElement('div');
    element.id = 'pdf-export-temp-wrapper';
    element.style.cssText = "width: 790px; padding: 2.5rem; color: #000; background-color: #fff; box-sizing: border-box;";
    
    // Support CSS/Tailwind copying by fetching page style rules
    let styleContent = '';
    document.querySelectorAll('style, link[rel="stylesheet"]').forEach(el => {
      if (el.tagName === 'STYLE') {
        styleContent += el.innerHTML;
      } else if (el.tagName === 'LINK') {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = el.href;
        element.appendChild(link);
      }
    });

    element.innerHTML += `
      <style>
        ${styleContent}
        .tmpl-modern { font-family: 'Inter', sans-serif; line-height: 1.35; color: #1e293b; }
        .tmpl-modern .resume-header { border-bottom: 2px solid #6366f1; padding-bottom: 0.5rem; margin-bottom: 0.8rem; }
        .tmpl-modern .resume-name { font-size: 1.8rem; font-weight: 800; color: #0f172a; margin: 0 0 0.15rem 0; letter-spacing: -0.03em; }
        .tmpl-modern .resume-title { font-size: 1rem; color: #6366f1; font-weight: 600; margin: 0 0 0.35rem 0; }
        .tmpl-modern .resume-contacts { font-size: 0.75rem; color: #64748b; display: flex; gap: 0.8rem; flex-wrap: wrap; }
        .tmpl-modern .resume-section { margin-bottom: 0.8rem; }
        .tmpl-modern .resume-section-title { font-size: 0.9rem; font-weight: 700; text-transform: uppercase; color: #0f172a; border-bottom: 1px solid #e2e8f0; padding-bottom: 0.15rem; margin-bottom: 0.4rem; letter-spacing: 0.05em; }
        .tmpl-modern .resume-section-content { font-size: 0.8rem; color: #334155; white-space: pre-wrap; }

        .tmpl-executive { font-family: 'Georgia', serif; line-height: 1.45; color: #1e293b; }
        .tmpl-executive .resume-header { text-align: center; border-bottom: 1px double #94a3b8; padding-bottom: 0.6rem; margin-bottom: 1rem; }
        .tmpl-executive .resume-name { font-family: 'Playfair Display', Georgia, serif; font-size: 2rem; font-weight: 700; color: #1e293b; margin: 0 0 0.2rem 0; }
        .tmpl-executive .resume-title { font-size: 0.85rem; font-style: italic; color: #475569; margin: 0 0 0.4rem 0; text-transform: uppercase; letter-spacing: 0.08em; }
        .tmpl-executive .resume-contacts { font-size: 0.75rem; color: #475569; display: flex; justify-content: center; gap: 1rem; flex-wrap: wrap; }
        .tmpl-executive .resume-section { margin-bottom: 1rem; }
        .tmpl-executive .resume-section-title { font-family: 'Playfair Display', Georgia, serif; font-size: 0.95rem; font-weight: 700; color: #1e293b; text-align: center; border-bottom: 1px solid #cbd5e1; padding-bottom: 0.1rem; margin-bottom: 0.5rem; }
        .tmpl-executive .resume-section-content { font-size: 0.82rem; color: #334155; text-align: justify; white-space: pre-wrap; }

        .tmpl-creative { font-family: 'Inter', sans-serif; line-height: 1.4; color: #1e293b; }
        .tmpl-creative .resume-container { display: grid; grid-template-columns: 200px 1fr; gap: 1rem; }
        .tmpl-creative .resume-header { grid-column: 1 / -1; background: linear-gradient(135deg, #1e1b4b 0%, #312e81 100%); color: #ffffff; padding: 1.2rem; border-radius: 6px; margin-bottom: 0.3rem; }
        .tmpl-creative .resume-name { font-size: 1.9rem; font-weight: 900; color: #ffffff; margin: 0 0 0.15rem 0; letter-spacing: -0.02em; }
        .tmpl-creative .resume-title { font-size: 1rem; color: #fbbf24; font-weight: 600; margin: 0 0 0.5rem 0; text-transform: uppercase; letter-spacing: 0.05em; }
        .tmpl-creative .resume-contacts { font-size: 0.75rem; color: #c7d2fe; display: flex; gap: 0.8rem; flex-wrap: wrap; }
        .tmpl-creative .resume-sidebar { border-right: 1px solid #e2e8f0; padding-right: 1rem; }
        .tmpl-creative .resume-main { padding-left: 0.3rem; }
        .tmpl-creative .resume-section { margin-bottom: 0.8rem; }
        .tmpl-creative .resume-section-title { font-size: 0.85rem; font-weight: 800; color: #1e1b4b; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 0.4rem; display: inline-block; border-bottom: 2px solid #fbbf24; padding-bottom: 0.1rem; }
        .tmpl-creative .resume-section-content { font-size: 0.78rem; color: #475569; white-space: pre-wrap; }

        .tmpl-original { font-family: monospace, Courier, monospace; font-size: 10px; line-height: 1.4; white-space: pre-wrap; color: #000; }
      </style>
      ${html}
    `;
    wrapper.appendChild(element);
    document.body.appendChild(wrapper);

    const opt = {
      margin:       0.5,
      filename:     downloadName,
      image:        { type: 'jpeg', quality: 0.98 },
      html2canvas:  { scale: 2, logging: false, useCORS: true, scrollY: 0, scrollX: 0 },
      jsPDF:        { unit: 'in', format: 'a4', orientation: 'portrait' }
    };
    
    html2pdf().set(opt).from(element).save().then(() => {
      wrapper.remove();
    }).catch(err => {
      console.error("PDF Export failed:", err);
      wrapper.remove();
      alert("Export failed: " + err.message);
    });
    alert(`Downloaded PDF formatting matches style: ${downloadName}`);
    return;
  }

  if (targetFormat === 'docx') {
    downloadName = lastName.replace(/\.[^/.]+$/, "") + '-download.docx';
    const docxHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
      <head><title>Resume</title><style>body { font-family: Arial; font-size: 11pt; line-height: 1.5; white-space: pre-wrap; }</style></head>
      <body>${text.replace(/\n/g, '<br>')}</body></html>`;
    const blob = new Blob(['\ufeff' + docxHtml], { type: 'application/msword' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = downloadName;
    a.click();
    URL.revokeObjectURL(a.href);
    alert(`Downloaded DOCX formatting style: ${downloadName}`);
    return;
  }

  // Default plaintext formats
  downloadName = lastName.replace(/\.[^/.]+$/, "") + '-download.' + targetFormat;
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = downloadName;
  a.click();
  URL.revokeObjectURL(a.href);
  alert(`Downloaded resume: ${downloadName}`);
}

// ══════════════════════════════════════════════════
// PANEL 4: APPLICATIONS
// ══════════════════════════════════════════════════
async function loadApplications() {
  try {
    const res = await fetchAPI('/api/applications');
    if (!res.ok) return;
    userApps = await res.json();
    const container = document.getElementById('appsList');

    if (userApps.length === 0) {
      container.innerHTML = '<div class="empty-state"><div class="empty-state-icon">💼</div><h4>No applications yet</h4><p>Start applying to jobs to track them here.</p><a href="search.html" class="btn-primary" style="text-decoration:none; display:inline-block;">Search Jobs</a></div>';
      return;
    }

    // Also load employer-side status
    const ivRes = await fetchAPI('/api/seeker/interviews');
    const interviews = ivRes.ok ? await ivRes.json() : [];

    container.innerHTML = userApps.map(app => {
      // Find updated status from employer side
      let statusLabel = app.status || 'applied';
      const statusClass = 'status-' + statusLabel;
      const hasInterview = interviews.some(iv => iv.jobTitle === app.jobTitle);
      if (hasInterview && statusLabel === 'applied') statusLabel = 'interview';

      return `
        <div class="job-card">
          <div class="job-card-top">
            <div class="job-card-logo">${(app.companyName || 'C').charAt(0)}</div>
            <span style="font-size:0.72rem; color:var(--dash-text-3)">${timeAgo(app.appliedAt)}</span>
          </div>
          <div class="job-card-title">${app.jobTitle}</div>
          <div class="job-card-company">${app.companyName}</div>
          <div class="job-card-meta">
            <span>📅 Applied ${formatDate(app.appliedAt)}</span>
            <span>🏢 ${app.portal || 'JobSyncAI'}</span>
          </div>
          <div class="job-card-actions">
            <span class="job-card-status ${statusClass}">${statusLabel.charAt(0).toUpperCase() + statusLabel.slice(1)}</span>
            <a href="job.html?id=${app.jobId}" class="btn-outline" style="padding:0.4rem 1rem; font-size:0.75rem; text-decoration:none;">View Job</a>
          </div>
        </div>`;
    }).join('');
  } catch (e) { console.error(e); }
}

// ══════════════════════════════════════════════════
// PANEL 5: SAVED JOBS
// ══════════════════════════════════════════════════
async function loadSavedJobs() {
  try {
    const res = await fetchAPI('/api/seeker/saved-jobs');
    if (!res.ok) return;
    const saved = await res.json();
    const container = document.getElementById('savedJobsList');

    if (saved.length === 0) {
      container.innerHTML = '<div class="empty-state"><div class="empty-state-icon">❤️</div><h4>No saved jobs</h4><p>Save jobs you\'re interested in to review later.</p><a href="search.html" class="btn-primary" style="text-decoration:none; display:inline-block">Browse Jobs</a></div>';
      return;
    }

    container.innerHTML = saved.map(s => {
      const job = s.job;
      return `
        <div class="job-card">
          <div class="job-card-top">
            <div class="job-card-logo">${job.companyLogo ? `<img src="${job.companyLogo}" alt="">` : (job.companyName || 'J').charAt(0)}</div>
            <button class="btn-ghost" style="padding:0.3rem 0.6rem; font-size:0.72rem; color:var(--dash-red);" onclick="unsaveJob('${job.id}')">✕ Remove</button>
          </div>
          <div class="job-card-title">${job.title}</div>
          <div class="job-card-company">${job.companyName}</div>
          <div class="job-card-meta">
            <span>📍 ${job.location || 'Remote'}</span>
            <span>💰 ${job.salary || 'Competitive'}</span>
          </div>
          <div class="job-card-actions">
            <span style="font-size:0.72rem; color:var(--dash-text-3)">Saved ${timeAgo(s.savedAt)}</span>
            <a href="job.html?id=${job.id}" class="btn-outline" style="padding:0.4rem 1rem; font-size:0.75rem; text-decoration:none;">View →</a>
          </div>
        </div>`;
    }).join('');
  } catch (e) { console.error(e); }
}

async function unsaveJob(jobId) {
  try {
    await fetchAPI('/api/seeker/saved-jobs/' + jobId, { method: 'DELETE' });
    loadSavedJobs();
  } catch (e) { console.error(e); }
}

// ══════════════════════════════════════════════════
// PANEL 6: AI CAREER COACH
// ══════════════════════════════════════════════════
async function sendCoachMsg(text) {
  const input = document.getElementById('coachInput');
  const message = text || input.value.trim();
  if (!message) return;
  input.value = '';

  // Hide suggestions after first message
  document.getElementById('coachSuggestions').style.display = 'none';

  const msgDiv = document.getElementById('coachMessages');
  // Add user message
  msgDiv.innerHTML += `<div class="coach-msg user">${escapeHtml(message)}</div>`;
  msgDiv.scrollTop = msgDiv.scrollHeight;

  // Add typing indicator
  const typingId = 'typing-' + Date.now();
  msgDiv.innerHTML += `<div class="coach-msg ai" id="${typingId}" style="opacity:0.6">🤖 Thinking...</div>`;
  msgDiv.scrollTop = msgDiv.scrollHeight;

  try {
    const res = await fetchAPI('/api/ai/coach', { method: 'POST', body: JSON.stringify({ message }) });
    const typing = document.getElementById(typingId);
    if (res.ok) {
      const data = await res.json();
      if (typing) typing.outerHTML = `<div class="coach-msg ai">${formatCoachReply(data.reply)}</div>`;
    } else {
      if (typing) typing.outerHTML = `<div class="coach-msg ai" style="color:var(--dash-red)">Sorry, I couldn't process that request. Please try again.</div>`;
    }
  } catch (e) {
    const typing = document.getElementById(typingId);
    if (typing) typing.outerHTML = `<div class="coach-msg ai" style="color:var(--dash-red)">Connection error. Please try again.</div>`;
  }
  msgDiv.scrollTop = msgDiv.scrollHeight;
}

function formatCoachReply(text) {
  // Basic markdown-like formatting
  return escapeHtml(text)
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>');
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// ══════════════════════════════════════════════════
// PANEL 7: INTERVIEWS
// ══════════════════════════════════════════════════
async function loadInterviews() {
  try {
    const res = await fetchAPI('/api/seeker/interviews');
    if (!res.ok) return;
    const interviews = await res.json();
    const container = document.getElementById('interviewsList');

    if (interviews.length === 0) {
      container.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📅</div><h4>No interviews scheduled</h4><p>When employers schedule interviews, they\'ll appear here.</p></div>';
      return;
    }

    container.innerHTML = interviews.map(iv => {
      const d = new Date(iv.date);
      const day = d.getDate();
      const month = d.toLocaleDateString('en-US', { month: 'short' });
      const time = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      const badgeClass = iv.status === 'upcoming' ? 'badge-upcoming' : 'badge-completed';

      return `
        <div class="interview-card">
          <div class="interview-date-box">
            <span class="iv-day">${day}</span>
            <span class="iv-month">${month}</span>
          </div>
          <div class="interview-info">
            <h4>${iv.jobTitle}</h4>
            <p>${iv.companyName} • ${iv.type} • ${time}</p>
            ${iv.meetLink ? `<a href="${iv.meetLink}" target="_blank" class="btn-outline" style="padding:0.3rem 0.8rem; font-size:0.72rem; text-decoration:none; display:inline-block; margin-top:0.25rem;">🔗 Join Meeting</a>` : ''}
            ${iv.notes ? `<div style="font-size:0.75rem; color:var(--dash-text-3); margin-top:0.25rem;">📝 ${iv.notes}</div>` : ''}
          </div>
          <span class="interview-badge ${badgeClass}">${iv.status === 'upcoming' ? '🕐 Upcoming' : '✓ Completed'}</span>
        </div>`;
    }).join('');
  } catch (e) { console.error(e); }
}

// ══════════════════════════════════════════════════
// PANEL 8: MESSAGES
// ══════════════════════════════════════════════════
async function loadConversations() {
  try {
    const res = await fetchAPI('/api/seeker/conversations');
    if (!res.ok) return;
    const convos = await res.json();
    const container = document.getElementById('msgConversations');

    // Update badge
    const totalUnread = convos.reduce((sum, c) => sum + (c.unread || 0), 0);
    if (totalUnread > 0) {
      const b = document.getElementById('sb-msg-count');
      b.textContent = totalUnread;
      b.style.display = '';
    }

    if (convos.length === 0) {
      container.innerHTML = '<div class="empty-state" style="padding:2rem"><div class="empty-state-icon">💬</div><p>No conversations yet</p></div>';
      return;
    }

    container.innerHTML = convos.map(c => `
      <div class="msg-list-item ${currentConversationId === c.id ? 'active' : ''}" onclick="openConversation('${c.id}')">
        <div class="msg-avatar">${c.companyLogo ? `<img src="${c.companyLogo}" alt="">` : (c.companyName || 'C').charAt(0)}</div>
        <div class="msg-preview">
          <div class="msg-preview-name">${c.companyName}</div>
          <div class="msg-preview-text">${c.jobTitle} — ${c.lastMessage}</div>
        </div>
        <div style="text-align:right">
          <div class="msg-preview-time">${timeAgo(c.lastMessageTime)}</div>
          ${c.unread > 0 ? '<div class="msg-unread-dot" style="margin-top:4px; margin-left:auto"></div>' : ''}
        </div>
      </div>
    `).join('');
  } catch (e) { console.error(e); }
}

async function openConversation(convId) {
  currentConversationId = convId;
  try {
    const res = await fetchAPI(`/api/seeker/conversations/${convId}/messages`);
    if (!res.ok) return;
    const data = await res.json();

    const chatTitle = document.getElementById('msgChatTitle');
    const chatSub = document.getElementById('msgChatSub');
    const chatInputBar = document.getElementById('msgChatInputBar');
    if (chatTitle) chatTitle.textContent = data.companyName;
    if (chatSub) chatSub.textContent = data.jobTitle;
    if (chatInputBar) chatInputBar.style.display = 'flex';

    const body = document.getElementById('msgChatBody');
    if (body) {
      body.innerHTML = (data.messages || []).map(m => `
        <div class="msg-bubble ${m.sender === 'candidate' ? 'sent' : 'received'}">
          ${escapeHtml(m.text)}
          <div class="msg-bubble-time">${formatTime(m.timestamp)}</div>
        </div>
      `).join('');
      body.scrollTop = body.scrollHeight;
    }

    // Refresh conversation list to update read status
    loadConversations();
  } catch (e) { console.error(e); }
}

async function sendMessage() {
  if (!currentConversationId) return;
  const input = document.getElementById('msgChatInput');
  const text = input.value.trim();
  if (!text) return;
  input.value = '';

  const body = document.getElementById('msgChatBody');
  body.innerHTML += `<div class="msg-bubble sent">${escapeHtml(text)}<div class="msg-bubble-time">Just now</div></div>`;
  body.scrollTop = body.scrollHeight;

  try {
    await fetchAPI(`/api/seeker/conversations/${currentConversationId}/messages`, { method: 'POST', body: JSON.stringify({ text }) });
    loadConversations();
  } catch (e) { console.error(e); }
}

// ══════════════════════════════════════════════════
// PANEL 9: LEARNING HUB
// ══════════════════════════════════════════════════
async function loadLearningHub() {
  const container = document.getElementById('learningGrid');
  if (!container) return;
  container.innerHTML = '<div class="empty-state" style="padding:2rem;"><div class="spinner"></div><p>Loading resources...</p></div>';
  try {
    const res = await fetchAPI('/api/seeker/learning');
    if (!res.ok) throw new Error();
    const resources = await res.json();
    if (resources.length === 0) {
      container.innerHTML = '<div class="empty-state" style="padding:2rem;"><div class="empty-state-icon">📚</div><h4>No learning resources available</h4></div>';
      return;
    }
    container.innerHTML = resources.map(r => `
      <div class="learning-card">
        <div style="height:140px; background:${r.color || 'var(--dash-primary-light)'}; display:flex; align-items:center; justify-content:center; font-size:3rem;">${r.icon || '📚'}</div>
        <div class="learning-card-body">
          <h4>${r.title}</h4>
          <p>${r.desc}</p>
          <div class="learning-card-meta">
            <span>${r.category}</span>
            <span>⏱️ ${r.duration}</span>
          </div>
        </div>
      </div>
    `).join('');
  } catch (e) {
    container.innerHTML = '<div class="empty-state" style="padding:2rem;"><div class="empty-state-icon">⚠️</div><p>Failed to load learning resources</p></div>';
  }
}

// ══════════════════════════════════════════════════
// PANEL 10: SKILL ASSESSMENTS
// ══════════════════════════════════════════════════
async function loadAssessments() {
  try {
    const res = await fetchAPI('/api/seeker/assessments');
    if (!res.ok) return;
    const assessments = await res.json();
    const container = document.getElementById('assessGrid');

    if (assessments.length === 0) {
      container.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🏆</div><h4>No assessments available</h4></div>';
      return;
    }

    const diffColors = { Beginner: 'var(--dash-green)', Intermediate: 'var(--dash-orange)', Advanced: 'var(--dash-red)' };

    container.innerHTML = assessments.map(a => `
      <div class="assess-card">
        <div class="assess-card-badge" style="background:${a.completed ? 'var(--dash-green-light)' : 'var(--dash-blue-light)'}; color:${a.completed ? 'var(--dash-green)' : 'var(--dash-blue)'};">
          ${a.completed ? '✓ Completed' : '● Available'}
        </div>
        <h4 style="margin-top:0.5rem">${a.title}</h4>
        <div class="assess-card-meta">
          <span style="color:${diffColors[a.difficulty] || 'var(--dash-text-3)'}; font-weight:600;">${a.difficulty}</span> • 
          ${a.category} • ${a.questionCount} Questions • ${a.duration} min
        </div>
        ${a.completed ? `
          <div class="assess-progress"><div class="assess-progress-fill" style="width:${a.score}%; background:${a.score >= 70 ? 'var(--dash-green)' : 'var(--dash-orange)'}"></div></div>
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size:0.82rem; font-weight:700; color:${a.score >= 70 ? 'var(--dash-green)' : 'var(--dash-orange)'};">Score: ${a.score}%</span>
            <button class="btn-outline" style="font-size:0.72rem; padding:0.35rem 0.8rem;" onclick="startQuiz('${a.id}')">Retake</button>
          </div>
        ` : `
          <button class="btn-primary" style="width:100%; margin-top:0.5rem; font-size:0.82rem; padding:0.65rem;" onclick="startQuiz('${a.id}')">Start Assessment →</button>
        `}
      </div>
    `).join('');
  } catch (e) { console.error(e); }
}

async function startQuiz(assessId) {
  try {
    const res = await fetchAPI('/api/seeker/assessments/' + assessId);
    if (!res.ok) return;
    quizData = await res.json();
    quizAnswers = new Array(quizData.questions.length).fill(-1);
    quizCurrentQ = 0;
    renderQuizQuestion();
    document.getElementById('quizOverlay').classList.add('active');
    document.getElementById('quizTitle').textContent = quizData.title;
  } catch (e) { console.error(e); }
}

function renderQuizQuestion() {
  const q = quizData.questions[quizCurrentQ];
  document.getElementById('quizProgress').textContent = `Question ${quizCurrentQ + 1} of ${quizData.questions.length}`;
  document.getElementById('quizProgressBar').style.width = ((quizCurrentQ + 1) / quizData.questions.length * 100) + '%';
  document.getElementById('quizQuestion').textContent = q.q;
  
  document.getElementById('quizOptions').innerHTML = q.options.map((opt, i) => 
    `<div class="quiz-option ${quizAnswers[quizCurrentQ] === i ? 'selected' : ''}" onclick="selectQuizOption(${i})">${opt}</div>`
  ).join('');

  document.getElementById('quizPrevBtn').style.display = quizCurrentQ > 0 ? '' : 'none';
  const isLast = quizCurrentQ === quizData.questions.length - 1;
  document.getElementById('quizNextBtn').textContent = isLast ? 'Submit ✓' : 'Next →';
}

function selectQuizOption(idx) {
  quizAnswers[quizCurrentQ] = idx;
  document.querySelectorAll('.quiz-option').forEach((el, i) => {
    el.classList.toggle('selected', i === idx);
  });
}

function quizNext() {
  if (quizAnswers[quizCurrentQ] === -1) {
    alert('Please select an answer.');
    return;
  }
  if (quizCurrentQ === quizData.questions.length - 1) {
    submitQuiz();
  } else {
    quizCurrentQ++;
    renderQuizQuestion();
  }
}

function quizPrev() {
  if (quizCurrentQ > 0) {
    quizCurrentQ--;
    renderQuizQuestion();
  }
}

async function submitQuiz() {
  try {
    const res = await fetchAPI('/api/seeker/assessments/' + quizData.id + '/submit', {
      method: 'POST', body: JSON.stringify({ answers: quizAnswers })
    });
    if (res.ok) {
      const result = await res.json();
      const emoji = result.score >= 70 ? '🎉' : '💪';
      document.getElementById('quizModal').innerHTML = `
        <button class="quiz-close" onclick="closeQuiz()">✕</button>
        <div style="text-align:center; padding:2rem 0;">
          <div style="font-size:4rem; margin-bottom:1rem">${emoji}</div>
          <h3 style="margin:0 0 0.5rem; color:var(--dash-text)">${result.score >= 70 ? 'Excellent!' : 'Keep Practicing!'}</h3>
          <div style="font-size:2.5rem; font-weight:800; color:${result.score >= 70 ? 'var(--dash-green)' : 'var(--dash-orange)'}; margin-bottom:0.5rem">${result.score}%</div>
          <p style="color:var(--dash-text-2); font-size:0.88rem">${result.correct} out of ${result.total} correct</p>
          <button class="btn-primary" onclick="closeQuiz()" style="margin-top:1.5rem">Done</button>
        </div>`;
    }
  } catch (e) {
    alert('Error submitting quiz. Please try again.');
  }
}

function closeQuiz() {
  document.getElementById('quizOverlay').classList.remove('active');
  // Reset modal
  document.getElementById('quizModal').innerHTML = `
    <button class="quiz-close" onclick="closeQuiz()">✕</button>
    <h3 id="quizTitle">Assessment</h3>
    <div class="quiz-progress-text" id="quizProgress">Question 1 of 5</div>
    <div class="assess-progress" style="margin-bottom:1.5rem"><div class="assess-progress-fill" id="quizProgressBar" style="width:20%; background: var(--dash-primary)"></div></div>
    <div class="quiz-question" id="quizQuestion"></div>
    <div class="quiz-options" id="quizOptions"></div>
    <div class="quiz-nav">
      <button class="btn-ghost" id="quizPrevBtn" onclick="quizPrev()" style="display:none">← Previous</button>
      <div></div>
      <button class="btn-primary" id="quizNextBtn" onclick="quizNext()">Next →</button>
    </div>`;
  loadAssessments();
}

// ══════════════════════════════════════════════════
// PANEL 11: ANALYTICS
// ══════════════════════════════════════════════════


// ══════════════════════════════════════════════════
// PANEL 12: SETTINGS
// ══════════════════════════════════════════════════
async function loadSettings() {
  try {
    const res = await fetchAPI('/api/seeker/settings');
    if (!res.ok) return;
    const settings = await res.json();

    const darkToggle = document.getElementById('settingDarkMode');
    if (darkToggle) darkToggle.classList.toggle('on', settings.darkMode || document.body.classList.contains('dark-mode'));

    const emailToggle = document.getElementById('settingEmail');
    if (emailToggle) emailToggle.classList.toggle('on', settings.emailNotifications !== false);

    const alertToggle = document.getElementById('settingAlerts');
    if (alertToggle) alertToggle.classList.toggle('on', settings.jobAlerts !== false);

    const vis = document.getElementById('settingVisibility');
    if (vis) vis.value = settings.profileVisibility || 'public';
  } catch (e) { console.error(e); }
}

function toggleSetting(el, key) {
  const isOn = el.classList.toggle('on');
  saveSetting(key, isOn);
}

async function saveSetting(key, value) {
  try {
    await fetchAPI('/api/seeker/settings', { method: 'PUT', body: JSON.stringify({ [key]: value }) });
  } catch (e) { console.error(e); }
}

// ══════════════════════════════════════════════════
// INITIAL LOAD
// ══════════════════════════════════════════════════
async function loadUserHeader() {
  const token = getToken();
  if (!token) { window.location.href = 'login.html'; return; }

  try {
    const [meRes, profRes] = await Promise.all([
      fetchAPI('/api/auth/me'),
      fetchAPI('/api/profile')
    ]);

    if (meRes.ok) {
      const meData = await meRes.json();
      const initial = meData.user.name?.charAt(0)?.toUpperCase() || 'U';
      
      // Check if avatarUrl is configured in user profile
      const profData = profRes.ok ? await profRes.clone().json() : {};
      const avatarUrl = profData?.profile?.personalDetails?.avatarUrl;
      const avatarHtml = avatarUrl ? `<img src="${avatarUrl}" alt="" style="width:100%; height:100%; object-fit:cover; border-radius:inherit;">` : initial;

      const headerAv = document.getElementById('headerAvatar');
      if (headerAv) {
        if (avatarUrl) headerAv.innerHTML = avatarHtml;
        else headerAv.textContent = initial;
      }
      
      const sidebarAv = document.getElementById('sidebarAvatar');
      if (sidebarAv) {
        if (avatarUrl) sidebarAv.innerHTML = avatarHtml;
        else sidebarAv.textContent = initial;
      }
      const localSidebarAv = document.getElementById('localSidebarAvatar');
      if (localSidebarAv) {
        if (avatarUrl) localSidebarAv.innerHTML = avatarHtml;
        else localSidebarAv.textContent = initial;
      }
      
      const sidebarName = document.getElementById('sidebarUserName');
      if (sidebarName) sidebarName.textContent = meData.user.name || 'User';
      const localSidebarName = document.getElementById('localSidebarUserName');
      if (localSidebarName) localSidebarName.textContent = meData.user.name || 'User';
      
      const planText = meData.user.plan ? meData.user.plan.charAt(0).toUpperCase() + meData.user.plan.slice(1).replace('_', ' ') + ' Plan' : 'Free Plan';
      const sidebarPlan = document.getElementById('sidebarUserPlan');
      if (sidebarPlan) sidebarPlan.textContent = planText;
      const localSidebarPlan = document.getElementById('localSidebarUserPlan');
      if (localSidebarPlan) localSidebarPlan.textContent = planText;
    }

    if (profRes.ok) {
      const profData = await profRes.json();
      userProfile = profData.profile || {};
    }
  } catch (e) {
    console.error('Header load error:', e);
  }
}

// Check for unread notifications
async function checkNotifications() {
  try {
    const res = await fetchAPI('/api/notifications');
    if (res.ok) {
      const notifs = await res.json();
      const unread = notifs.filter(n => !n.is_read).length;
      const dot = document.getElementById('notifDot');
      if (dot) dot.style.display = unread > 0 ? '' : 'none';
    }
  } catch (e) { /* silent */ }
}

// ── DASHBOARD RESUME GENERATION ──
function showResumeForm(show) {
  const viewCont = document.getElementById('resumeViewContainer');
  const editCont = document.getElementById('resumeEditContainer');
  if (show) {
    viewCont.style.display = 'none';
    editCont.style.display = 'block';
    // Pre-populate target fields if profile has data
    const manualInput = document.getElementById('dash-res-manual');
    const roleInput = document.getElementById('dash-res-role');
    const unameInput = document.getElementById('dash-res-uname');
    const textInput = document.getElementById('dash-res-text');
    const companyInput = document.getElementById('dash-res-company');
    const jdInput = document.getElementById('dash-res-jd');
    const fileInput = document.getElementById('dash-res-file');
    
    if(manualInput) manualInput.value = '';
    if(roleInput) roleInput.value = '';
    if(unameInput) { unameInput.value = ''; unameInput.style.display = 'none'; }
    if(textInput) textInput.value = '';
    if(companyInput) companyInput.value = '';
    if(jdInput) jdInput.value = '';
    if(fileInput) fileInput.value = '';
  } else {
    viewCont.style.display = 'block';
    editCont.style.display = 'none';
  }
}

function selectResumeChip(el) {
  const container = document.getElementById('dash-res-chips');
  if (container) {
    container.querySelectorAll('.chip').forEach(c => c.classList.remove('on'));
  }
  el.classList.add('on');
}

async function generateDashboardResume() {
  const textInput = document.getElementById('dash-res-text');
  const manualInput = document.getElementById('dash-res-manual');
  const roleInput = document.getElementById('dash-res-role');
  const companyInput = document.getElementById('dash-res-company');
  const jdInput = document.getElementById('dash-res-jd');
  const loadEl = document.getElementById('dash-res-load');
  const btnEl = document.getElementById('dash-res-btn');
  const errEl = document.getElementById('dash-res-err');

  const input = (textInput?.value || '').trim() || (manualInput?.value || '').trim();
  const role = (roleInput?.value || '').trim();

  if (!input) return alert('Please upload a resume file or describe your professional profile.');
  if (!role) return alert('Please enter your target job role.');

  const mode = document.querySelector('#dash-res-chips .chip.on')?.dataset.v || 'rewrite';

  // Toggle busy UI
  if (btnEl) btnEl.style.display = 'none';
  if (loadEl) loadEl.style.display = 'flex';
  if (errEl) { errEl.style.display = 'none'; errEl.textContent = ''; }

  try {
    const res = await fetchAPI('/api/resume/generate', {
      method: 'POST',
      body: JSON.stringify({
        input,
        role,
        mode,
        company: companyInput?.value || '',
        jd: jdInput?.value || ''
      })
    });

    if (res.status === 429 || res.status === 403) {
      const errData = await res.json();
      if (errEl) {
        errEl.textContent = errData.message || 'Limit exceeded. Please upgrade your subscription plan.';
        errEl.style.display = 'block';
      }
      return;
    }

    if (!res.ok) {
      const errData = await res.json();
      throw new Error(errData.error || `HTTP ${res.status}`);
    }

    // Success
    showResumeForm(false);
    await loadResume();

  } catch (err) {
    if (errEl) {
      errEl.textContent = err.message || 'An error occurred during resume generation.';
      errEl.style.display = 'block';
    }
  } finally {
    if (btnEl) btnEl.style.display = 'block';
    if (loadEl) loadEl.style.display = 'none';
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  initDarkMode();

  const urlParams = new URLSearchParams(window.location.search);

  // Normal logged in flow
  await loadUserHeader();

  // Read target panel from URL search param
  const targetPanel = urlParams.get('panel') || 'dashboard';

  const sidebarItem = document.querySelector(`.sidebar-item[data-panel="${targetPanel}"]`);
  switchDashPanel(targetPanel, sidebarItem);

  checkNotifications();
});


