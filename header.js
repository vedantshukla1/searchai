/**
 * Shared site header/navigation — dynamically mounted for consistent, responsive header across all seeker pages.
 * Integrates unread notifications badge in the navbar.
 */
(function () {
  const currentPath = window.location.pathname;

  // Active link helper
  function isActive(href) {
    return currentPath.endsWith(href) ? 'active' : '';
  }

  const html = `
  <div class="nav-container">
    <a class="logo" href="index.html">JobSync<em>AI</em></a>
    <nav class="nav-links">
      <a class="nav-link ${isActive('index.html')}" href="index.html">Home</a>
      <a class="nav-link ${isActive('search.html')}" href="search.html">Search Jobs</a>
      <a class="nav-link ${isActive('latest.html')}" href="latest.html">Latest Jobs</a>
      <a class="nav-link ${isActive('ats.html')}" href="ats.html">ATS Score</a>
      <a class="nav-link ${isActive('resume.html')}" href="resume.html">Resume AI</a>
      <a class="nav-link ${isActive('tips.html')}" href="tips.html">Career Tips</a>
    </nav>
    <div class="nav-actions">
      <!-- Guest Links -->
      <a class="btn btn-outline auth-guest" href="login.html" id="navLoginBtn" style="display:none;">Sign In</a>
      <a class="btn btn-outline auth-guest" href="employer/" id="navSignupBtn" style="display:none;">Post Job</a>
      <!-- User Links -->
      <div class="nav-user-controls auth-user">
        <!-- Notification Bell -->
        <a href="notifications.html" class="nav-notif-btn" id="navNotifBtn" style="position:left; font-size:1.2rem; text-decoration:none; color:inherit; display:flex; align-items:left; justify-content:center; width:36px; height:36px; border-radius:50%; border:1px solid var(--border); background:var(--surface);">
          🔔
          <span id="notifDot" style="display:none; position:absolute; top:2px; right:2px; width:10px; height:10px; background:#ef4444; border-radius:50%; border:2px solid var(--surface);"></span>
        </a>
        <a class="btn btn-outline" href="profile.html" id="navProfileBtn">Dashboard</a>
      </div>
      
      <!-- Admin Links -->
      <a class="btn btn-primary auth-admin" href="admin/dashboard.html" style="display:none;" id="navAdminBtn">Admin Panel</a>
    </div>
    <button class="mobile-menu-btn" onclick="openSidebar()">☰</button>
  </div>
   
`
  const drawerHtml = `
 <div class="mobile-drawer-header">
   <p >hello</p>
  </div>
  <a class="nav-link ${isActive('index.html')}" href="index.html">Home</a>
  <a class="nav-link ${isActive('search.html')}" href="search.html">Search Jobs</a>
  <a class="nav-link ${isActive('latest.html')}" href="latest.html">Latest Jobs</a>
  <a class="nav-link ${isActive('ats.html')}" href="ats.html">ATS Score</a>
  <a class="nav-link ${isActive('resume.html')}" href="resume.html">Resume AI</a>
  <a class="nav-link ${isActive('tips.html')}" href="tips.html">Career Tips</a>
  
  <div class="mobile-drawer-auth" style="margin-top:2rem; display:flex; flex-direction:column; gap:0.75rem;">
    <!-- Mobile Guest -->
    <a class="btn btn-outline auth-guest" href="login.html" style="display:none; text-align:center;">Login/Sign Up</a>
    <a class="btn btn-primary auth-guest" href="employer/" style="display:none; text-align:center;">Post New Job</a>
    <!-- Mobile User -->
    <a href="notifications.html" class="btn btn-outline auth-user" style="display:none; justify-content:center; align-items:center; gap:0.5rem;">
      🔔 Notifications <span id="notifDotMobile" style="display:none; width:8px; height:8px; background:#ef4444; border-radius:50%;"></span>
    </a>
    <a class="btn btn-outline auth-user" href="profile.html" style="display:none; text-align:center;">Dashboard</a>
  </div>
  `;

  function mountHeader() {
    // 1. Mount Header Nav
    let nav = document.getElementById('headerNav');
    if (!nav) {
      nav = document.createElement('header');
      nav.id = 'headerNav';
      nav.className = 'header-nav';
      document.body.insertBefore(nav, document.body.firstChild);
    }
    nav.innerHTML = html;

    // 2. Mount Mobile Drawer
    let drawer = document.getElementById('mobileDrawer');
    if (!drawer) {
      drawer = document.createElement('div');
      drawer.id = 'mobileDrawer';
      drawer.className = 'mobile-drawer';
      document.body.appendChild(drawer);
    }
    drawer.innerHTML = drawerHtml;

    // 3. Update Auth & Notifications State
    updateAuthState();
  }

  async function updateAuthState() {
    const token = typeof getToken === 'function' ? getToken() : localStorage.getItem('token');
    
    const guests = document.querySelectorAll('.auth-guest');
    const users = document.querySelectorAll('.auth-user');
    const admins = document.querySelectorAll('.auth-admin');

    if (!token) {
      guests.forEach(el => el.style.display = '');
      users.forEach(el => el.style.display = 'none');
      admins.forEach(el => el.style.display = 'none');
      return;
    }

    // Toggle base visibility (will refine if admin check succeeds)
    guests.forEach(el => el.style.display = 'none');
    users.forEach(el => {
      if (el.tagName === 'DIV' || el.classList.contains('nav-user-controls')) {
        el.style.display = 'flex';
      } else {
        el.style.display = '';
      }
    });

    // Fetch user details & notification counts
    try {
      const fetchHeaders = { 'Authorization': `Bearer ${token}` };
      const meRes = await fetch('/api/auth/me', { headers: fetchHeaders });
      if (meRes.ok) {
        const meData = await meRes.json();
        if (meData.user && meData.user.role === 'admin') {
          admins.forEach(el => el.style.display = '');
        }
      }

      // Fetch notification count
      const notifRes = await fetch('/api/notifications', { headers: fetchHeaders });
      if (notifRes.ok) {
        const notifs = await notifRes.json();
        const unread = notifs.filter(n => !n.is_read).length;
        
        const dot = document.getElementById('notifDot');
        const dotMobile = document.getElementById('notifDotMobile');
        
        if (dot) dot.style.display = unread > 0 ? '' : 'none';
        if (dotMobile) dotMobile.style.display = unread > 0 ? '' : 'none';
      }
    } catch (e) {
      console.error('Header auth fetch error:', e);
    }
  }

  // Register header mount
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountHeader);
  } else {
    mountHeader();
  }
})();
