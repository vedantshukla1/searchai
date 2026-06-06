// ── JobSyncAI Unified Server (Port 3001) ──
require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const axios   = require('axios');
const path    = require('path');
const app     = express();
const http    = require('http');
const socketIo = require('socket.io');

const server  = http.createServer(app);
const io      = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST", "PUT", "DELETE"]
  }
});

const userSockets = new Map();

io.on('connection', (socket) => {
  console.log('⚡ Socket connected:', socket.id);
  socket.on('register', (userId) => {
    if (!userId) return;
    if (!userSockets.has(userId)) {
      userSockets.set(userId, new Set());
    }
    userSockets.get(userId).add(socket.id);
    console.log(`👤 Registered user ${userId} to socket ${socket.id}`);
  });
  socket.on('disconnect', () => {
    console.log('⚡ Socket disconnected:', socket.id);
    for (const [userId, sockets] of userSockets.entries()) {
      if (sockets.has(socket.id)) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          userSockets.delete(userId);
        }
        console.log(`👤 Deregistered user ${userId} from socket ${socket.id}`);
        break;
      }
    }
  });
});

function sendRealTimeNotification(userId, notification) {
  const sockets = userSockets.get(userId);
  if (sockets) {
    sockets.forEach(socketId => {
      io.to(socketId).emit('notification', notification);
    });
  }
}

function triggerNotification(userId, title, message, type, category, referenceId, priority, targetRole = 'user') {
  let enabled = true;
  if (targetRole === 'user') {
    const empData = db.readEmployeeDB();
    const prefs = (empData.notification_preferences || []).find(p => p.userId === userId);
    if (prefs && prefs.in_app_enabled === false) {
      enabled = false;
    }
  } else if (targetRole === 'employer') {
    const employerData = db.readEmployerDB();
    const prefs = (employerData.notification_preferences || []).find(p => p.userId === userId);
    if (prefs && prefs.in_app_enabled === false) {
      enabled = false;
    }
  }

  if (!enabled) return null;

  const notif = {
    id: 'notif_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
    userId,
    title,
    message,
    type: type || 'INFO',
    category,
    referenceId: referenceId || '',
    priority: priority || 'MEDIUM',
    is_read: false,
    created_at: new Date().toISOString()
  };

  if (targetRole === 'admin') {
    const adminData = db.readAdminDB();
    adminData.notifications = adminData.notifications || [];
    adminData.notifications.push(notif);
    db.writeAdminDB(adminData);
  } else if (targetRole === 'employer') {
    const employerData = db.readEmployerDB();
    employerData.notifications = employerData.notifications || [];
    employerData.notifications.push(notif);
    db.writeEmployerDB(employerData);
  } else {
    const employeeData = db.readEmployeeDB();
    employeeData.notifications = employeeData.notifications || [];
    employeeData.notifications.push(notif);
    db.writeEmployeeDB(employeeData);
  }

  sendRealTimeNotification(userId, notif);
  return notif;
}

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

const db = require('./database.js');
const plans = require('./plans.js');
const { userHasPremiumAccess, isWithinLimit, resetDailyLimits, resetMonthlyLimits, UPGRADE_MESSAGES, getPlanLimits, isPremiumPlan, getUsageCount } = plans;
const razorpayService = require('./razorpayService.js');

const JSEARCH_KEY   = process.env.JSEARCH_KEY;
const GROQ_KEY      = process.env.GROQ_KEY;

function isRealApplyUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  return trimmed !== '#' && /^https?:\/\/.+/i.test(trimmed);
}

function isLinkedInUrl(url) {
  return /linkedin\.com/i.test(url || '');
}

/** Pick the best real apply URL from JSearch fields (prefers direct employer links over LinkedIn). */
function resolveJsearchApplyLink(j) {
  const candidates = [];

  if (isRealApplyUrl(j.job_apply_link)) {
    candidates.push({
      link: j.job_apply_link.trim(),
      direct: j.job_apply_is_direct === true,
      publisher: j.job_publisher || ''
    });
  }

  for (const opt of (j.apply_options || [])) {
    if (isRealApplyUrl(opt.apply_link)) {
      candidates.push({
        link: opt.apply_link.trim(),
        direct: opt.is_direct === true,
        publisher: opt.publisher || ''
      });
    }
  }

  if (!candidates.length) return '';

  const directNonLinkedIn = candidates.find(c => c.direct && !isLinkedInUrl(c.link));
  if (directNonLinkedIn) return directNonLinkedIn.link;

  const anyNonLinkedIn = candidates.find(c => !isLinkedInUrl(c.link));
  if (anyNonLinkedIn) return anyNonLinkedIn.link;

  return candidates[0].link;
}

function getJsearchErrorStatus(err) {
  const status = err.response?.status;
  if (status === 429) return 'quota_exceeded';
  if (status === 403) return 'forbidden';
  if (status === 401) return 'invalid_key';
  return 'error';
}

/** All search keywords must appear in title and/or skills (strict match). */
function matchesTitleSearch(searchTitle, fields) {
  if (!searchTitle || !searchTitle.trim()) return true;
  const words = searchTitle.toLowerCase().split(/\s+/).filter(w => w.length > 1);
  if (!words.length) return true;
  const haystack = fields.filter(Boolean).join(' ').toLowerCase();
  return words.every(w => haystack.includes(w));
}

const loginAttempts = {};
const pendingOtps = {};
const pendingSignups = {};

function checkRateLimit(email) {
  const record = loginAttempts[email];
  if (record && record.attempts >= 5) {
    const timePassed = Date.now() - record.lastAttempt;
    if (timePassed < 15 * 60 * 1000) {
      const minsLeft = Math.ceil((15 * 60 * 1000 - timePassed) / 60000);
      return { limited: true, message: `Too many failed attempts. Try again in ${minsLeft} minute(s).` };
    } else {
      record.attempts = 0;
    }
  }
  return { limited: false };
}

function recordLoginAttempt(email, success) {
  if (success) {
    delete loginAttempts[email];
  } else {
    if (!loginAttempts[email]) {
      loginAttempts[email] = { attempts: 0, lastAttempt: 0 };
    }
    loginAttempts[email].attempts += 1;
    loginAttempts[email].lastAttempt = Date.now();
  }
}


// ── Serving Static Files ──────────────────────────
app.use((req, res, next) => {
  try {
    const adminData = db.readAdminDB();
    if (adminData.settings && adminData.settings.maintenanceMode) {
      const isApiAdmin = req.path.startsWith('/api/admin');
      const isAdminHtml = req.path.startsWith('/admin');
      const isHealth = req.path === '/health';
      if (!isApiAdmin && !isAdminHtml && !isHealth) {
        if (req.path.startsWith('/api/')) {
          return res.status(503).json({ error: 'System is currently undergoing maintenance. Please try again later.', maintenance: true });
        } else {
          return res.status(503).send(`
            <!DOCTYPE html>
            <html lang="en">
            <head>
              <meta charset="UTF-8">
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
              <title>Maintenance Mode | JobSyncAI</title>
              <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&display=swap" rel="stylesheet">
              <style>
                body {
                  font-family: 'Inter', sans-serif;
                  background: #0f172a;
                  color: #f8fafc;
                  display: flex;
                  flex-direction: column;
                  align-items: center;
                  justify-content: center;
                  height: 100vh;
                  margin: 0;
                  text-align: center;
                  padding: 1rem;
                }
                .container {
                  max-width: 500px;
                  background: #1e293b;
                  padding: 2.5rem;
                  border-radius: 16px;
                  box-shadow: 0 10px 25px -5px rgba(0,0,0,0.3);
                  border: 1px solid #334155;
                }
                h1 { font-size: 2.25rem; font-weight: 800; margin-bottom: 1rem; color: #f59e0b; }
                p { font-size: 1rem; color: #94a3b8; line-height: 1.6; margin-bottom: 2rem; }
                .badge {
                  display: inline-block;
                  background: rgba(245, 158, 11, 0.1);
                  color: #f59e0b;
                  padding: 0.5rem 1rem;
                  border-radius: 9999px;
                  font-weight: 600;
                  font-size: 0.85rem;
                  margin-bottom: 1.5rem;
                }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="badge">🛠️ Under Maintenance</div>
                <h1>We'll Be Right Back!</h1>
                <p>JobSyncAI is currently undergoing scheduled systems maintenance to improve our platform. We apologize for any inconvenience caused.</p>
                <div style="font-size:0.8rem; color:#64748b;">Please try again in a few minutes.</div>
              </div>
            </body>
            </html>
          `);
        }
      }
    }
  } catch (e) {
    console.error("Maintenance check error:", e);
  }
  next();
});

app.use('/employer', express.static(path.join(__dirname, 'employer')));
app.use('/admin', express.static(path.join(__dirname, 'admin')));
app.use(express.static(__dirname)); // Seeker pages at root

// ── CUSTOM MIDDLEWARES ────────────────────────────
function authenticateEmployee(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });
  const data = db.readEmployeeDB();
  const userId = data.tokens[token];
  if (!userId) return res.status(401).json({ error: 'Invalid token' });
  const user = data.users.find(u => u.id === userId);
  if (!user) return res.status(401).json({ error: 'User not found' });
  req.user = user;
  next();
}

function optionalEmployeeAuth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return next();
  const data = db.readEmployeeDB();
  const userId = data.tokens[token];
  if (userId) {
    const user = data.users.find(u => u.id === userId);
    if (user) req.user = user;
  }
  next();
}

function authenticateEmployer(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });
  const data = db.readEmployerDB();
  const userId = data.tokens[token];
  if (!userId) return res.status(401).json({ error: 'Invalid token' });

  let companyId = null;
  let user = data.employers.find(e => e.id === userId);
  let teamMember = null;
  if (user) {
    companyId = user.id;
  } else {
    teamMember = data.team.find(t => t.id === userId);
    if (teamMember) {
      companyId = teamMember.companyId;
      user = data.employers.find(e => e.id === companyId);
    }
  }

  if (!user) return res.status(401).json({ error: 'Employer not found' });
  req.user = user;
  req.teamMember = teamMember;
  req.companyId = companyId;
  next();
}

function requireEmployerPermission(permission) {
  return (req, res, next) => {
    if (!req.teamMember) {
      return next();
    }
    const permissions = req.teamMember.permissions || [];
    if (permissions.includes(permission)) {
      return next();
    }
    const role = req.teamMember.role;
    if (role === 'admin') {
      return next();
    }
    if (role === 'recruiter') {
      if (['jobs:write', 'applicants:read', 'applicants:write'].includes(permission)) {
        return next();
      }
    }
    if (role === 'hiring_manager') {
      if (['applicants:read'].includes(permission)) {
        return next();
      }
    }
    return res.status(403).json({ error: 'Forbidden: You do not have permission to perform this action.' });
  };
}

function authenticateAdmin(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });
  const data = db.readAdminDB();
  const userId = data.adminTokens[token];
  if (!userId) return res.status(401).json({ error: 'Invalid token' });
  const admin = data.admins.find(a => a.id === userId);
  if (!admin) return res.status(401).json({ error: 'Admin not found' });
  req.admin = admin;
  next();
}

function requirePermission(permission) {
  return (req, res, next) => {
    if (req.admin.id === 'admin1') return next();
    const perms = req.admin.permissions || [];
    if (perms.includes('admin')) return next();
    
    if (permission === 'blogs' || permission === 'articles') {
      if (perms.includes('blogs') || perms.includes('articles')) return next();
    } else if (perms.includes(permission)) {
      return next();
    }
    return res.status(403).json({ error: 'Forbidden: Insufficient privileges.' });
  };
}

function publicUserPayload(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role || 'user',
    plan: user.plan || 'free',
    profile: user.profile || { personalDetails: {}, skills: [], experience: [], education: [], certifications: [], portfolioLinks: [], resumeUrl: '', completionPercentage: 0 },
    isPremium: userHasPremiumAccess(user),
    subscription: user.subscription || { status: 'inactive' },
    usage: user.usage || {},
    stats: user.stats || { savedJobs: 0, atsChecks: 0, resumesBuilt: 0 }
  };
}

// ── EMPLOYEE PORTAL APIs ──────────────────────────
app.post('/api/auth/signup', (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: 'Missing fields' });
  
  const data = db.readEmployeeDB();
  const normalized = email.trim().toLowerCase();
  if (data.users.some(u => u.email === normalized)) {
    return res.status(400).json({ error: 'Email already exists' });
  }

  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  pendingSignups[normalized] = {
    name,
    password,
    otp,
    expiresAt: Date.now() + 5 * 60 * 1000
  };

  console.log(`[SECURITY OTP] Seeker Signup OTP for ${normalized}: ${otp}`);

  res.json({ mfaRequired: true, email: normalized, otp, action: 'signup' });
});

app.post('/api/auth/verify-signup-otp', (req, res) => {
  const { email, otp } = req.body;
  const normalized = String(email || '').trim().toLowerCase();
  const record = pendingSignups[normalized];

  if (!record || record.otp !== String(otp).trim() || Date.now() > record.expiresAt) {
    return res.status(401).json({ error: 'Invalid or expired OTP' });
  }

  delete pendingSignups[normalized];

  const data = db.readEmployeeDB();
  if (data.users.some(u => u.email === normalized)) {
    return res.status(400).json({ error: 'Email already exists' });
  }

  const user = {
    id: 'emp_u_' + Date.now(),
    name: record.name,
    email: normalized,
    passwordHash: db.hashPasswordSecure(record.password),
    authProvider: 'local',
    role: 'user',
    plan: 'free',
    createdAt: new Date().toISOString(),
    profile: { personalDetails: { name: record.name, email: normalized }, skills: [], experience: [], education: [], certifications: [], portfolioLinks: [], resumeUrl: '', completionPercentage: 10 }
  };
  data.users.push(user);
  db.writeEmployeeDB(data);

  const token = db.generateToken();
  data.tokens[token] = user.id;
  db.writeEmployeeDB(data);

  // Trigger Admin notification
  triggerNotification('admin1', 'New Seeker Registration 👤', `New user registration: ${user.name} (${user.email})`, 'INFO', 'New user registrations', user.id, 'MEDIUM', 'admin');

  res.json({ token, user: publicUserPayload(user) });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  const normalized = String(email || '').trim().toLowerCase();

  const limitStatus = checkRateLimit(normalized);
  if (limitStatus.limited) {
    return res.status(429).json({ error: limitStatus.message });
  }

  const data = db.readEmployeeDB();
  const user = data.users.find(u => u.email === normalized);
  if (!user || !db.verifyPassword(password, user.passwordHash)) {
    recordLoginAttempt(normalized, false);
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  recordLoginAttempt(normalized, true);

  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  pendingOtps[normalized] = {
    userId: user.id,
    otp,
    expiresAt: Date.now() + 5 * 60 * 1000
  };

  console.log(`[SECURITY OTP] Seeker Login OTP for ${normalized}: ${otp}`);

  res.json({ mfaRequired: true, email: normalized, otp, action: 'login' });
});

app.post('/api/auth/verify-otp', (req, res) => {
  const { email, otp } = req.body;
  const normalized = String(email || '').trim().toLowerCase();
  const record = pendingOtps[normalized];

  if (!record || record.otp !== String(otp).trim() || Date.now() > record.expiresAt) {
    return res.status(401).json({ error: 'Invalid or expired OTP' });
  }

  delete pendingOtps[normalized];

  const data = db.readEmployeeDB();
  const user = data.users.find(u => u.id === record.userId);
  if (!user) return res.status(401).json({ error: 'User not found' });

  const token = db.generateToken();
  data.tokens[token] = user.id;
  db.writeEmployeeDB(data);

  res.json({ token, user: publicUserPayload(user) });
});

app.get('/api/auth/google/config', (req, res) => {
  res.json({
    enabled: !!process.env.GOOGLE_CLIENT_ID,
    clientId: process.env.GOOGLE_CLIENT_ID || ''
  });
});

app.post('/api/auth/google', async (req, res) => {
  let email = req.body.email;
  let name = req.body.name;

  if (req.body.credential) {
    try {
      const verifyRes = await axios.get(`https://oauth2.googleapis.com/tokeninfo?id_token=${req.body.credential}`);
      email = verifyRes.data.email;
      name = verifyRes.data.name;
    } catch (err) {
      console.error('Google token verification failed:', err.message);
      return res.status(400).json({ error: 'Google authentication failed: Invalid token' });
    }
  }

  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return res.status(400).json({ error: 'Email is required' });

  const limitStatus = checkRateLimit(normalized);
  if (limitStatus.limited) {
    return res.status(429).json({ error: limitStatus.message });
  }

  const data = db.readEmployeeDB();
  let user = data.users.find(u => u.email === normalized);
  if (!user) {
    user = {
      id: 'emp_u_' + Date.now(),
      name: name || 'Google User',
      email: normalized,
      passwordHash: db.hashPasswordSecure('google_oauth_dummy'),
      authProvider: 'google',
      role: 'user',
      plan: 'free',
      createdAt: new Date().toISOString(),
      profile: { personalDetails: { name: name || 'Google User', email: normalized }, skills: [], experience: [], education: [], certifications: [], portfolioLinks: [], resumeUrl: '', completionPercentage: 10 }
    };
    data.users.push(user);
    db.writeEmployeeDB(data);
  }

  recordLoginAttempt(normalized, true);

  const token = db.generateToken();
  data.tokens[token] = user.id;
  db.writeEmployeeDB(data);

  res.json({ token, user: publicUserPayload(user) });
});





app.get('/api/auth/me', authenticateEmployee, (req, res) => {
  res.json({ user: publicUserPayload(req.user) });
});

app.get('/api/profile', authenticateEmployee, (req, res) => {
  res.json({ profile: req.user.profile });
});

app.get('/api/profile/:id', (req, res) => {
  const data = db.readEmployeeDB();
  const user = data.users.find(u => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: 'Profile not found' });
  res.json({
    name: user.name,
    email: user.email,
    profile: user.profile || {}
  });
});

app.put('/api/profile', authenticateEmployee, (req, res) => {
  const { profile } = req.body;
  const data = db.readEmployeeDB();
  const user = data.users.find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  // Update personal credentials if provided
  if (profile.personalDetails) {
    if (profile.personalDetails.name) {
      user.name = profile.personalDetails.name;
    }
    if (profile.personalDetails.email) {
      const existingUser = data.users.find(u => u.email === profile.personalDetails.email && u.id !== user.id);
      if (existingUser) {
        return res.status(400).json({ error: 'Email address is already in use.' });
      }
      user.email = profile.personalDetails.email;
    }
    if (profile.personalDetails.password) {
      if (profile.personalDetails.password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters.' });
      }
      user.passwordHash = db.hashPasswordSecure(profile.personalDetails.password);
    }
  }

  user.profile = { ...user.profile, ...profile };
  
  // Calculate completion percentage
  let score = 15;
  if (user.profile.personalDetails?.phone) score += 15;
  if (user.profile.personalDetails?.summary) score += 15;
  if (user.profile.skills?.length > 0) score += 15;
  if (user.profile.experience) score += 15;
  if (user.profile.education) score += 15;
  if (user.profile.certifications?.length > 0) score += 10;
  user.profile.completionPercentage = Math.min(100, score);

  db.writeEmployeeDB(data);
  res.json({ profile: user.profile, user: publicUserPayload(user) });
});

// Seeker job query (Internal bridging to Employer database file)
app.get('/api/jobs', optionalEmployeeAuth, (req, res) => {
  const { title, location } = req.query;
  const employerData = db.readEmployerDB();
  const empData = db.readEmployeeDB();
  const appliedJobIds = req.user ? empData.applications.filter(a => a.userId === req.user.id).map(a => a.jobId) : [];

  let jobs = employerData.jobs.filter(j => j.status === 'active' && !appliedJobIds.includes(j.id));

  if (title) {
    const q = title.toLowerCase();
    jobs = jobs.filter(j => j.title.toLowerCase().includes(q) || j.department.toLowerCase().includes(q));
  }
  if (location) {
    const q = location.toLowerCase();
    jobs = jobs.filter(j => j.location.toLowerCase().includes(q));
  }

  // Populate company names and matching scores
  const results = jobs.map(j => {
    const company = employerData.employers.find(e => e.id === j.companyId);
    let matchScore = 75;
    if (req.user) {
      const userSkills = req.user.profile?.skills || [];
      const matches = j.skills.filter(s => userSkills.some(us => us.toLowerCase().includes(s.toLowerCase())));
      matchScore = j.skills.length ? Math.round((matches.length / j.skills.length) * 100) : 75;
    }
    return {
      id: j.id,
      title: j.title,
      company: j.companyName || j.employerName || (company ? company.companyName : 'MetaCorp'),
      companyLogo: j.companyLogo || (company ? company.profile?.logo : ''),
      location: j.location,
      workMode: j.workMode,
      type: j.type,
      department: j.department,
      skills: j.skills,
      salary: j.salary,
      description: j.description,
      benefits: j.benefits,
      openings: j.openings,
      posted: 'Recently',
      matchScore,
      whyMatch: 'Matches your job search query parameters.',
      applyLink: j.job_apply_link || j.applyLink || j.applyUrl || '#',
      jobSource: j.jobSource || (j.postedBy === 'admin' ? 'admin' : 'recruiter')
    };
  });

  const isPremium = req.user ? userHasPremiumAccess(req.user) : false;
  const freeLimit = getPlanLimits('free').searchResults;
  const finalResults = isPremium ? results : results.slice(0, freeLimit);

  res.json({ jobs: finalResults, totalCount: results.length, isPremium });
});

// Seeker job search via POST (used by the search page doSearch())
app.post('/api/jobs', optionalEmployeeAuth, async (req, res) => {
  const { title, location, exp, type, industry, posted, skills, resumeText } = req.body;
  const isPremium = req.user ? userHasPremiumAccess(req.user) : false;

  // Build user skill set from body + profile
  let userSkills = [];
  if (skills) {
    userSkills = skills.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  }
  if (req.user && req.user.profile?.skills) {
    const profileSkills = req.user.profile.skills.map(s => s.toLowerCase());
    userSkills = [...new Set([...userSkills, ...profileSkills])];
  }

  // ─── 1. LOCAL JOBS (Priority — same filters as external, shown first when matched) ──
  const employerData = db.readEmployerDB();
  let localJobs = employerData.jobs.filter(j => j.status === 'active');

  if (title) {
    localJobs = localJobs.filter(j =>
      matchesTitleSearch(title, [j.title, j.department || '', ...(j.skills || [])])
    );
  }

  if (location) {
    const q = location.toLowerCase().trim();
    const broadTerms = ['india', 'anywhere', 'all', 'any', 'all india', 'pan india'];
    if (!broadTerms.includes(q)) {
      localJobs = localJobs.filter(j => {
        const jobLoc = (j.location || '').toLowerCase();
        const workMode = (j.workMode || '').toLowerCase();
        return jobLoc.includes(q) ||
          (q.includes('remote') && (workMode === 'remote' || jobLoc.includes('remote')));
      });
    }
  }

  if (type) {
    const q = type.toLowerCase();
    localJobs = localJobs.filter(j => (j.type || j.workMode || '').toLowerCase().includes(q));
  }

  if (exp) {
    const lowerExp = exp.toLowerCase();
    if (lowerExp.includes('fresher')) {
      localJobs = localJobs.filter(j => (j.experience || '').toLowerCase().includes('0-1') || (j.experience || '').toLowerCase().includes('fresher') || !(j.experience));
    } else if (lowerExp.includes('junior')) {
      localJobs = localJobs.filter(j => (j.experience || '').toLowerCase().includes('1-3') || (j.experience || '').toLowerCase().includes('junior') || (j.experience || '').toLowerCase().includes('fresher'));
    } else if (lowerExp.includes('mid')) {
      localJobs = localJobs.filter(j => (j.experience || '').toLowerCase().includes('3-5') || (j.experience || '').toLowerCase().includes('mid'));
    } else if (lowerExp.includes('senior')) {
      localJobs = localJobs.filter(j => (j.experience || '').toLowerCase().includes('5+') || (j.experience || '').toLowerCase().includes('senior'));
    }
  }

  if (industry) {
    const lowerInd = industry.toLowerCase();
    localJobs = localJobs.filter(j => (j.department || j.industry || j.description || '').toLowerCase().includes(lowerInd));
  }

  if (posted) {
    const limitMs = posted === '24h' ? 24 * 3600000 : posted === '3d' ? 3 * 24 * 3600000 : posted === '7d' ? 7 * 24 * 3600000 : 0;
    if (limitMs > 0) {
      localJobs = localJobs.filter(j => {
        const pDate = j.createdAt || j.created_at || j.postedAt || j.date;
        if (!pDate) return true;
        return Date.now() - new Date(pDate).getTime() <= limitMs;
      });
    }
  }

  const localResults = localJobs.map(j => {
    const company = employerData.employers.find(e => e.id === j.companyId);
    const companyName = j.companyName || j.employerName || (company ? company.companyName : 'Company');
    let matchScore = 75;

    if (userSkills.length > 0 && j.skills && j.skills.length > 0) {
      const matches = j.skills.filter(s =>
        userSkills.some(us => s.toLowerCase().includes(us) || us.includes(s.toLowerCase()))
      );
      matchScore = Math.max(55, Math.round((matches.length / j.skills.length) * 100));
    }

    if (title && j.title.toLowerCase().includes(title.toLowerCase())) {
      matchScore = Math.min(100, matchScore + 10);
    }

    matchScore = Math.min(100, matchScore + 10);

    return {
      id: j.id,
      title: j.title,
      company: companyName,
      companyLogo: j.companyLogo || (company ? company.profile?.logo : ''),
      location: j.location,
      workMode: j.workMode,
      type: j.type,
      department: j.department,
      skills: j.skills,
      salary: j.salary,
      description: j.description,
      benefits: j.benefits,
      openings: j.openings,
      posted: 'Recently',
      matchScore,
      whyMatch: 'Matches your search — posted by a verified employer on JobSyncAI.',
      topSkills: (j.skills || []).slice(0, 5),
      applyLink: j.job_apply_link || j.applyLink || j.applyUrl || '#',
      jobSource: j.jobSource || (j.postedBy === 'admin' ? 'admin' : 'recruiter'),
      postedBy: j.postedBy || 'recruiter',
      portal: 'JobSyncAI',
      source: 'local'
    };
  });

  // ─── 2. JSEARCH API JOBS (External) ─────────────
  let externalResults = [];
  let jsearchStatus = JSEARCH_KEY ? 'skipped' : 'no_key';
  if (JSEARCH_KEY && title) {
    let apiJobs = [];
    try {
      const query = `${title}${location ? ' in ' + location : ''}`;
      const jsearchRes = await axios.get('https://jsearch.p.rapidapi.com/search', {
        params: {
          query,
          page: '1',
          num_pages: '2', // Reduced from 10 to 2 to prevent 429 rate limit exceptions on free RapidAPI tier
          date_posted: 'all'
        },
        headers: {
          'x-rapidapi-key': JSEARCH_KEY,
          'x-rapidapi-host': 'jsearch.p.rapidapi.com'
        },
        timeout: 20000
      });

      apiJobs = jsearchRes.data?.data || [];
      jsearchStatus = 'ok';
      console.log(`✅ JSearch returned ${apiJobs.length} external jobs for "${query}"`);
    } catch (err) {
      jsearchStatus = getJsearchErrorStatus(err);
      console.warn(`⚠️ JSearch API error (${jsearchStatus}):`, err.response?.data?.message || err.message);
    }

    externalResults = apiJobs.map(j => {
      const applyLink = resolveJsearchApplyLink(j);
      if (!applyLink) return null;
      let matchScore = 65;

      // Skill matching for external jobs
      const jobText = [
        j.job_title || '',
        j.job_description || '',
        ...(j.job_required_skills?.slice(0, 10) || [])
      ].join(' ').toLowerCase();

      if (userSkills.length > 0) {
        const matched = userSkills.filter(s => jobText.includes(s));
        matchScore = Math.max(50, Math.min(90, 50 + Math.round((matched.length / userSkills.length) * 40)));
      }

      // Title relevance boost
      if (title && (j.job_title || '').toLowerCase().includes(title.toLowerCase())) {
        matchScore = Math.min(95, matchScore + 8);
      }

      // Format salary
      let salary = '';
      if (j.job_min_salary && j.job_max_salary) {
        const currency = j.job_salary_currency || 'USD';
        const period = j.job_salary_period === 'YEAR' ? '/yr' : j.job_salary_period === 'MONTH' ? '/mo' : '';
        salary = `${currency} ${Math.round(j.job_min_salary).toLocaleString()} – ${Math.round(j.job_max_salary).toLocaleString()}${period}`;
      }

      // Time ago
      let posted = '';
      if (j.job_posted_at_datetime_utc) {
        const diff = Date.now() - new Date(j.job_posted_at_datetime_utc).getTime();
        const hrs = Math.floor(diff / 3600000);
        if (hrs < 1) posted = 'Just now';
        else if (hrs < 24) posted = `${hrs}h ago`;
        else posted = `${Math.floor(hrs / 24)}d ago`;
      }

      return {
        id: j.job_id || 'ext_' + Math.random().toString(36).slice(2),
        title: j.job_title || 'Untitled',
        company: j.employer_name || 'Company',
        companyLogo: j.employer_logo || '',
        location: j.job_city ? `${j.job_city}, ${j.job_country || ''}`.trim() : (j.job_country || 'Remote'),
        type: j.job_employment_type || '',
        salary,
        posted,
        matchScore,
        whyMatch: j.job_highlights?.Qualifications?.[0] || 'Matches your search criteria from external job boards.',
        topSkills: (j.job_required_skills || []).slice(0, 5),
        applyLink,
        portal: j.job_publisher || 'External',
        source: 'jsearch'
      };
    }).filter(Boolean);

    if (title) {
      externalResults = externalResults.filter(j =>
        matchesTitleSearch(title, [j.title, ...(j.topSkills || [])])
      );
    }
    if (location) {
      const q = location.toLowerCase().trim();
      const broadTerms = ['india', 'anywhere', 'all', 'any', 'all india', 'pan india'];
      if (!broadTerms.includes(q)) {
        externalResults = externalResults.filter(j => {
          const jobLoc = (j.location || '').toLowerCase();
          return jobLoc.includes(q) || (q.includes('remote') && jobLoc.includes('remote'));
        });
      }
    }

    // Apply advanced filters to external results
    if (type) {
      const q = type.toLowerCase();
      externalResults = externalResults.filter(j => (j.type || '').toLowerCase().includes(q));
    }
    if (exp) {
      const lowerExp = exp.toLowerCase();
      if (lowerExp.includes('fresher')) {
        externalResults = externalResults.filter(j => (j.title + ' ' + j.whyMatch).toLowerCase().includes('fresher') || (j.title + ' ' + j.whyMatch).toLowerCase().includes('entry') || (j.title + ' ' + j.whyMatch).toLowerCase().includes('junior') || !(j.title.toLowerCase().includes('senior') || j.title.toLowerCase().includes('lead')));
      } else if (lowerExp.includes('junior')) {
        externalResults = externalResults.filter(j => (j.title + ' ' + j.whyMatch).toLowerCase().includes('junior') || (j.title + ' ' + j.whyMatch).toLowerCase().includes('fresher') || !(j.title.toLowerCase().includes('senior') || j.title.toLowerCase().includes('lead') || j.title.toLowerCase().includes('manager')));
      } else if (lowerExp.includes('mid')) {
        externalResults = externalResults.filter(j => !(j.title.toLowerCase().includes('junior') || j.title.toLowerCase().includes('intern') || j.title.toLowerCase().includes('fresher') || j.title.toLowerCase().includes('lead')));
      } else if (lowerExp.includes('senior')) {
        externalResults = externalResults.filter(j => (j.title + ' ' + j.whyMatch).toLowerCase().includes('senior') || (j.title + ' ' + j.whyMatch).toLowerCase().includes('lead') || (j.title + ' ' + j.whyMatch).toLowerCase().includes('manager') || (j.title + ' ' + j.whyMatch).toLowerCase().includes('director'));
      }
    }
    if (industry) {
      const lowerInd = industry.toLowerCase();
      externalResults = externalResults.filter(j => (j.title + ' ' + j.whyMatch).toLowerCase().includes(lowerInd));
    }
    if (posted) {
      const limitDays = posted === '24h' ? 1 : posted === '3d' ? 3 : posted === '7d' ? 7 : 9999;
      externalResults = externalResults.filter(j => {
        if (!j.posted) return true;
        const lowerPosted = j.posted.toLowerCase();
        if (lowerPosted.includes('now') || lowerPosted.includes('just')) return true;
        const match = lowerPosted.match(/(\d+)\s*(h|d|day|hour)/);
        if (match) {
          const val = parseInt(match[1]);
          const unit = match[2];
          if (unit.startsWith('h')) {
            // Hours
            return (val / 24) <= limitDays;
          } else {
            // Days
            return val <= limitDays;
          }
        }
        return true;
      });
    }
  }

  // ─── 3. MERGE: Local first, then External ───────
  // Sort each group by matchScore
  localResults.sort((a, b) => b.matchScore - a.matchScore);
  externalResults.sort((a, b) => b.matchScore - a.matchScore);

  // Local jobs always come first (priority)
  const merged = [...localResults, ...externalResults].slice(0, 100);
  const freeLimit = getPlanLimits('free').searchResults;
  const finalResults = isPremium ? merged : merged.slice(0, freeLimit);

  res.json({
    jobs: finalResults,
    totalCount: merged.length,
    isPremium,
    localCount: localResults.length,
    externalCount: externalResults.length,
    jsearchStatus,
    jsearchConnected: !!JSEARCH_KEY
  });
});


// Simple recommendations cache in-memory
const recommendationsCache = new Map();

// AI-powered Job Recommendations
app.get('/api/jobs/recommendations', authenticateEmployee, async (req, res) => {
  console.time('recs_total');
  try {
    const user = req.user;
    const profile = user.profile || {};
    
    // Check Cache First (valid for 5 minutes)
    const cached = recommendationsCache.get(user.id);
    const now = Date.now();
    const isPremium = userHasPremiumAccess(user);
    if (cached && (now - cached.timestamp < 5 * 60 * 1000)) {
      console.log('⚡ Serving recommendations from cache (0ms)');
      console.timeEnd('recs_total');
      const gatedJobs = cached.jobs.map((j, index) => {
        if (index >= 10 && !isPremium) {
          return {
            id: j.id,
            title: j.title,
            source: j.source,
            matchScore: j.matchScore,
            whyMatch: 'Upgrade to Premium Pro to read this matching reason.',
            company: '••••••••••••',
            companyLogo: '',
            location: '••••••••',
            type: j.type,
            salary: '••••••••',
            posted: j.posted || 'Recently',
            applyLink: '#',
            gated: true
          };
        }
        return { ...j, gated: false };
      });
      return res.json({ jobs: gatedJobs, isPremium });
    }

    const resumeText = profile.resumeText || '';
    
    // Find target role search term
    const searchRole = profile.latestResumeRole || 
                       profile.personalDetails?.designation || 
                       profile.personalDetails?.headline || 
                       (profile.skills && profile.skills.length > 0 ? profile.skills.slice(0, 2).join(' ') : '') || 
                       'Software Developer';
                       
    const location = profile.personalDetails?.location || '';

    // 1. Get local active jobs
    const employerData = db.readEmployerDB();
    const empData = db.readEmployeeDB();
    const appliedJobIds = empData.applications.filter(a => a.userId === user.id).map(a => a.jobId);
    const localJobs = employerData.jobs.filter(j => j.status === 'active' && !appliedJobIds.includes(j.id));

    // 2. Fetch external jobs via JSearch API if available (with fast 3s timeout)
    let externalJobs = [];
    if (JSEARCH_KEY && searchRole) {
      console.time('recs_jsearch');
      try {
        const query = `${searchRole}${location ? ' in ' + location : ''}`;
        const jsearchRes = await axios.get('https://jsearch.p.rapidapi.com/search', {
          params: {
            query,
            page: '1',
            num_pages: '1',
            date_posted: 'all'
          },
          headers: {
            'x-rapidapi-key': JSEARCH_KEY,
            'x-rapidapi-host': 'jsearch.p.rapidapi.com'
          },
          timeout: 3000 // Reduced from 8s to 3s to prevent hanging on slow external API
        });
        const apiJobs = jsearchRes.data?.data || [];
        externalJobs = apiJobs.map(j => {
          let salary = 'Competitive';
          if (j.job_min_salary && j.job_max_salary) {
            salary = `${j.job_min_salary} - ${j.job_max_salary} ${j.job_salary_currency || 'USD'}`;
          }
          let posted = 'Recently';
          if (j.job_posted_at_datetimeurl || j.job_posted_at_timestamp) {
            const timestamp = j.job_posted_at_timestamp ? j.job_posted_at_timestamp * 1000 : Date.parse(j.job_posted_at_datetimeurl);
            if (!isNaN(timestamp)) {
              const diff = Date.now() - timestamp;
              const days = Math.floor(diff / (1000 * 60 * 60 * 24));
              posted = days <= 0 ? 'Today' : `${days}d ago`;
            }
          }
          return {
            id: j.job_id || 'ext_' + Math.random().toString(36).slice(2),
            title: j.job_title || 'Untitled',
            company: j.employer_name || 'Company',
            companyLogo: j.employer_logo || '',
            location: j.job_city ? `${j.job_city}, ${j.job_country || ''}`.trim() : (j.job_country || 'Remote'),
            type: j.job_employment_type || 'Full-time',
            salary,
            posted,
            skills: j.job_required_skills || (j.job_highlights?.Qualifications || []).slice(0, 5),
            description: j.job_description || '',
            applyLink: resolveJsearchApplyLink(j),
            portal: j.job_publisher || 'External',
            source: 'jsearch',
            createdAt: j.job_posted_at_datetimeurl || new Date().toISOString()
          };
        }).filter(j => isRealApplyUrl(j.applyLink));
      } catch (err) {
        console.warn('⚠️ JSearch error in recommendations:', err.response?.data?.message || err.message);
      }
      console.timeEnd('recs_jsearch');
      externalJobs = externalJobs.filter(j => !appliedJobIds.includes(j.id));
    }

    // Map local jobs to unified format
    const localJobsUnified = localJobs.map(j => {
      const company = employerData.employers.find(e => e.id === j.companyId);
      const applyLink = j.job_apply_link || j.applyLink || j.applyUrl || `job.html?id=${j.id}`;
      return {
        id: j.id,
        title: j.title,
        company: j.companyName || j.employerName || (company ? company.companyName : 'TechCorp'),
        companyLogo: j.companyLogo || (company ? company.profile?.logo : ''),
        location: j.location || 'Remote',
        type: j.type || 'Full-time',
        salary: j.salary || 'Competitive',
        skills: j.skills || [],
        description: j.description || '',
        applyLink: applyLink,
        source: 'local',
        createdAt: j.createdAt || new Date().toISOString(),
        portal: 'JobSync'
      };
    });

    // Combine local & JSearch jobs (limit to top 12 items for fast LLM processing)
    const combinedJobs = [...localJobsUnified, ...externalJobs].slice(0, 12);

    // 3. Score jobs via Groq AI
    let scoredMatches = [];
    if (combinedJobs.length > 0) {
      console.time('recs_groq');
      try {
        const candidateProfile = {
          skills: profile.skills || [],
          headline: profile.personalDetails?.headline || '',
          summary: profile.personalDetails?.summary || '',
          experience: profile.experience || '',
          education: profile.education || '',
          designation: profile.personalDetails?.designation || ''
        };

        const jobsPayload = combinedJobs.map(j => ({
          id: j.id,
          title: j.title,
          company: j.company,
          skills: j.skills,
          description: (j.description || '').substring(0, 300) // Keep description snippet short for fast processing
        }));

        const matchPrompt = `You are a professional AI job matching engine. Match the candidate's profile and resume with the list of jobs.
Evaluate each job based on how well it fits the candidate's skills, experience, and educational background.
Assign a matching score out of 100 and write a concise, compelling 1-sentence explanation of why it matches.

Candidate Profile:
${JSON.stringify(candidateProfile, null, 2)}

Candidate Resume Content:
${resumeText}

Jobs to evaluate:
${JSON.stringify(jobsPayload, null, 2)}

Return ONLY a valid JSON array of evaluation results (no intros or outros, no markdown code block backticks):
[
  {
    "id": "job_id",
    "matchScore": 85,
    "whyMatch": "AI reasoning..."
  }
]`;

        const groqRes = await axios.post(
          'https://api.groq.com/openai/v1/chat/completions',
          { 
            model: 'llama-3.1-8b-instant', 
            messages: [{ role: 'user', content: matchPrompt }], 
            max_tokens: 800, // Reduced from 1500 to 800 for faster output stream
            temperature: 0.2
          },
          { headers: { 'Authorization': `Bearer ${GROQ_KEY}`, 'Content-Type': 'application/json' }, timeout: 6000 }
        );

        const responseText = groqRes.data.choices[0].message.content.trim();
        const jsonStr = responseText.match(/\[[\s\S]*\]/)?.[0] || responseText;
        scoredMatches = JSON.parse(jsonStr);
      } catch (err) {
        console.error('⚠️ Groq AI scoring failed:', err.message);
        const userSkills = profile.skills || [];
        scoredMatches = combinedJobs.map(j => {
          const matches = (j.skills || []).filter(s => userSkills.some(us => us.toLowerCase().includes(s.toLowerCase())));
          const score = j.skills && j.skills.length ? Math.round((matches.length / j.skills.length) * 100) : 70;
          return {
            id: j.id,
            matchScore: score,
            whyMatch: `Matches your skills in ${matches.slice(0, 3).join(', ') || 'your profile'}.`
          };
        });
      }
      console.timeEnd('recs_groq');
    }

    // Map the scores and explanations back to our combined list
    let evaluatedJobs = combinedJobs.map(j => {
      const scoreObj = Array.isArray(scoredMatches) ? scoredMatches.find(m => m.id === j.id) : null;
      return {
        ...j,
        matchScore: scoreObj ? scoreObj.matchScore : 70,
        whyMatch: scoreObj ? scoreObj.whyMatch : 'Matches your profile details.'
      };
    });

    // Rank/sort jobs by matching score descending
    evaluatedJobs.sort((a, b) => b.matchScore - a.matchScore);

    // Save evaluated list to cache (without premium gating applied yet, so it is reusable)
    recommendationsCache.set(user.id, {
      timestamp: now,
      jobs: evaluatedJobs
    });

    // Apply premium gating
    evaluatedJobs = evaluatedJobs.map((j, index) => {
      if (index >= 10 && !isPremium) {
        return {
          id: j.id,
          title: j.title,
          source: j.source,
          matchScore: j.matchScore,
          whyMatch: 'Upgrade to Premium Pro to read this matching reason.',
          company: '••••••••••••',
          companyLogo: '',
          location: '••••••••',
          type: j.type,
          salary: '••••••••',
          posted: j.posted || 'Recently',
          applyLink: '#',
          gated: true
        };
      }
      return { ...j, gated: false };
    });

    console.timeEnd('recs_total');
    res.json({
      jobs: evaluatedJobs,
      isPremium
    });
  } catch (err) {
    console.error('Recommendations API error:', err);
    res.status(500).json({ error: err.message });
  }
});
// Single job detail
app.get('/api/jobs/:id', optionalEmployeeAuth, (req, res) => {
  const employerData = db.readEmployerDB();
  const job = employerData.jobs.find(j => j.id === req.params.id);
  if (!job) return res.status(404).json({ error: 'Job not found' });

  const company = employerData.employers.find(e => e.id === job.companyId);

  // Check if user already applied
  let alreadyApplied = false;
  if (req.user) {
    const empData = db.readEmployeeDB();
    alreadyApplied = empData.applications.some(a => a.userId === req.user.id && a.jobId === job.id);
  }

  // Calculate match score if user is logged in
  let matchScore = 70;
  if (req.user && req.user.profile?.skills) {
    const userSkills = req.user.profile.skills.map(s => s.toLowerCase());
    if (job.skills && job.skills.length > 0) {
      const matches = job.skills.filter(s =>
        userSkills.some(us => s.toLowerCase().includes(us) || us.includes(s.toLowerCase()))
      );
      matchScore = Math.max(50, Math.round((matches.length / job.skills.length) * 100));
    }
  }

  res.json({
    job: {
      id: job.id,
      title: job.title,
      department: job.department,
      experience: job.experience,
      skills: job.skills,
      salary: job.salary,
      location: job.location,
      workMode: job.workMode,
      type: job.type,
      description: job.description,
      benefits: job.benefits,
      openings: job.openings,
      status: job.status,
      createdAt: job.createdAt,
      applyLink: job.job_apply_link || job.applyLink || job.applyUrl || '#',
      jobSource: job.jobSource || (job.postedBy === 'admin' ? 'admin' : 'recruiter'),
      postedBy: job.postedBy || 'recruiter',
      company: {
        name: job.companyName || job.employerName || (company ? company.companyName : 'Company'),
        logo: job.companyLogo || (company ? company.profile?.logo || '' : ''),
        industry: job.industry || (company ? company.profile?.industry || '' : ''),
        size: job.size || (company ? company.profile?.size || '' : ''),
        location: job.location || (company ? company.profile?.location || '' : ''),
        website: job.website || job.applyLink || (company ? company.profile?.website || '' : ''),
        description: job.companyDescription || (company ? company.profile?.description || '' : ''),
        verified: job.postedBy === 'admin' ? true : (company ? company.verified : false),
        badge: job.postedBy === 'admin' ? true : (company ? company.verificationBadge : false)
      }
    },
    matchScore,
    alreadyApplied
  });
});

app.post('/api/jobs/apply', authenticateEmployee, (req, res) => {
  const { jobId, answers } = req.body;
  const employerData = db.readEmployerDB();
  const job = employerData.jobs.find(j => j.id === jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });

  const jobSrc = job.jobSource || (job.postedBy === 'admin' ? 'admin' : 'recruiter');
  const applyUrl = job.job_apply_link || job.applyLink || job.applyUrl;
  const hasApplyUrl = applyUrl && applyUrl !== '#' && applyUrl.trim() !== '';

  if (jobSrc === 'admin' && hasApplyUrl) {
    let dest = applyUrl.trim();
    if (!/^https?:\/\//i.test(dest)) dest = 'https://' + dest;
    return res.json({ success: true, directApply: true, redirect: dest });
  }

  // 1. Add applicant record to Employer DB
  const employeeSkills = req.user.profile?.skills || [];
  const matches = job.skills.filter(s => employeeSkills.some(us => us.toLowerCase().includes(s.toLowerCase())));
  const matchScore = job.skills.length ? Math.round((matches.length / job.skills.length) * 100) : 75;

  const applicantRecord = {
    id: 'app_rec_' + Date.now(),
    jobId,
    employeeId: req.user.id,
    employeeName: req.user.name,
    employeeEmail: req.user.email,
    companyId: job.companyId,
    resumeText: req.user.profile?.resumeText || '',
    resumeUrl: req.user.profile?.resumeUrl || '',
    pipelineStatus: 'applied',
    matchScore,
    atsScore: matchScore + 5,
    comments: [],
    interviews: [],
    answers: answers || {}
  };
  employerData.applicants.push(applicantRecord);
  db.writeEmployerDB(employerData);

  // 2. Add application record to Employee DB
  const employeeData = db.readEmployeeDB();
  const company = employerData.employers.find(e => e.id === job.companyId);
  const applicationRecord = {
    id: 'app_' + Date.now(),
    userId: req.user.id,
    jobId,
    companyId: job.companyId,
    jobTitle: job.title,
    companyName: company ? company.companyName : 'MetaCorp',
    status: 'applied',
    appliedAt: new Date().toISOString(),
    portal: job.postedBy === 'admin' ? 'Direct Apply' : (job.portal || 'JobSyncAI'),
    applyLink: job.job_apply_link || job.applyLink || '#'
  };
  employeeData.applications.push(applicationRecord);
  db.writeEmployeeDB(employeeData);

  // Trigger Seeker & Employer notifications
  triggerNotification(req.user.id, 'Application Submitted 📝', `Your application for ${job.title} has been successfully submitted.`, 'SUCCESS', 'Application Updates', jobId, 'MEDIUM', 'user');
  triggerNotification(job.companyId, 'New Application Received 👥', `You received a new application for ${job.title} from ${req.user.name}.`, 'INFO', 'New application received', applicantRecord.id, 'MEDIUM', 'employer');

  res.json({ success: true, application: applicationRecord });
});

app.get('/api/applications', authenticateEmployee, (req, res) => {
  const data = db.readEmployeeDB();
  const apps = data.applications.filter(a => a.userId === req.user.id);
  
  // Fetch live stats from employer DB
  const employerData = db.readEmployerDB();
  const enriched = apps.map(a => {
    const jobApplicants = employerData.applicants.filter(ap => ap.jobId === a.jobId);
    const totalApps = jobApplicants.length;
    const viewedApps = jobApplicants.filter(ap => ap.pipelineStatus && ap.pipelineStatus !== 'applied').length;
    
    // Ensure seeker status is always in sync with employer status
    const applicantRecord = jobApplicants.find(ap => ap.employeeId === req.user.id);
    const liveStatus = applicantRecord ? applicantRecord.pipelineStatus : a.status;

    return {
      ...a,
      status: liveStatus,
      totalApps,
      viewedApps
    };
  });
  
  res.json(enriched);
});

app.post('/api/applications', authenticateEmployee, (req, res) => {
  const { jobId, jobTitle, company, location, applyLink, jobType, salary, status, notes } = req.body;
  if (!jobId) return res.status(400).json({ error: 'Job ID is required' });

  const employeeData = db.readEmployeeDB();
  const employerData = db.readEmployerDB();

  // Find job company details if possible
  const job = employerData.jobs.find(j => j.id === jobId);
  if (job) {
    const jobSrc = job.jobSource || (job.postedBy === 'admin' ? 'admin' : 'recruiter');
    const applyUrl = job.job_apply_link || job.applyLink || job.applyUrl;
    const hasApplyUrl = applyUrl && applyUrl !== '#' && applyUrl.trim() !== '';
    if (jobSrc === 'admin' && hasApplyUrl) {
      return res.status(400).json({ error: 'Admin-posted jobs with external application links cannot be added to the tracker.' });
    }
  }
  const companyId = job ? job.companyId : 'emp1';

  // Check if application already exists
  let applicationRecord = employeeData.applications.find(a => a.userId === req.user.id && a.jobId === jobId);
  if (applicationRecord) {
    applicationRecord.status = status || applicationRecord.status;
    if (notes) applicationRecord.notes = notes;
    db.writeEmployeeDB(employeeData);
    return res.json({ success: true, application: applicationRecord });
  }

  applicationRecord = {
    id: 'app_' + Date.now(),
    userId: req.user.id,
    jobId,
    companyId,
    jobTitle: jobTitle || (job ? job.title : 'Untitled'),
    companyName: company || 'Company',
    location: location || '',
    applyLink: applyLink || '#',
    portal: job && job.postedBy === 'admin' ? 'Direct Apply' : 'Saved',
    status: status || 'saved',
    notes: notes || '',
    appliedAt: new Date().toISOString()
  };

  employeeData.applications.push(applicationRecord);
  db.writeEmployeeDB(employeeData);

  res.json({ success: true, application: applicationRecord });
});

// ── RESUME GENERATE & DOWNLOAD ────────────────────
app.post('/api/resume/generate', authenticateEmployee, async (req, res) => {
  const { input, role, mode, company, jd } = req.body;
  if (!input || !role) return res.status(400).json({ error: 'Resume content and target role are required.' });

  // Enforce plan limits
  resetDailyLimits(req.user);
  if (!isWithinLimit(req.user, 'resumeGenerationsPerDay')) {
    return res.status(403).json({ error: UPGRADE_MESSAGES.resumeGeneration, upgrade: true });
  }

  try {
    // 1. Generate resume via Groq
    const modePrompts = {
      rewrite: `Completely rewrite this resume for a "${role}" role${company ? ` at ${company}` : ''}. Keep the exact same section formatting, spacing, and structural style layout as the original resume input. Make it ATS-friendly, professional, and impactful.`,
      improve: `Improve this resume for a "${role}" role. Keep the exact same section formatting, spacing, and structural style layout as the original resume input. Fix grammar, strengthen bullet points, add measurable impact.`,
      tailor: `Tailor this resume specifically for a "${role}" role${company ? ` at ${company}` : ''}.${jd ? ` Job Description:\n${jd}` : ''} Keep the exact same section formatting, spacing, and structural style layout as the original resume input.`,
      fresher: `Create a professional fresher resume for a "${role}" role using the following details. Emphasize projects, skills, and education. Keep the exact same formatting structure style if matching original details.`
    };
    const prompt = `${modePrompts[mode] || modePrompts.rewrite}\n\nMaintain formatting and style of the original resume input exactly.\n\nResume Content:\n${input}`;

    const groqRes = await axios.post(
      'https://api.groq.com/openai/v1/chat/completions',
      { model: 'llama-3.1-8b-instant', messages: [{ role: 'user', content: prompt }], max_tokens: 3000 },
      { headers: { 'Authorization': `Bearer ${GROQ_KEY}`, 'Content-Type': 'application/json' } }
    );
    let resumeText = groqRes.data.choices[0].message.content;
    
    // Clean up conversational LLM intros/outros
    resumeText = resumeText.replace(/^(here is|sure|certainly|below is|here's|this is|i have|as requested)[\s\S]*?:/i, '').trim();
    resumeText = resumeText.replace(/^here is the (rewritten|improved|tailored|fresher) resume:?/i, '').trim();
    resumeText = resumeText.replace(/^(here is|below is) the resume for[\s\S]*?:/i, '').trim();
    resumeText = resumeText.replace(/\n\s*Note:[\s\S]*$/i, '').trim();

    // 2. Extract structured data from the generated resume
    let extractedData = {};
    try {
      const extractPrompt = `Extract structured data from this resume. Return ONLY valid JSON, no other text:\n{"skills":["skill1","skill2"],"summary":"2-3 line professional summary","experience":"work experience text","education":"education text"}\n\nResume:\n${resumeText}`;
      const extractRes = await axios.post(
        'https://api.groq.com/openai/v1/chat/completions',
        { model: 'llama-3.1-8b-instant', messages: [{ role: 'user', content: extractPrompt }], max_tokens: 1000 },
        { headers: { 'Authorization': `Bearer ${GROQ_KEY}`, 'Content-Type': 'application/json' } }
      );
      const extractText = extractRes.data.choices[0].message.content;
      const jsonStr = extractText.match(/\{[\s\S]*\}/)?.[0] || '{}';
      extractedData = JSON.parse(jsonStr);
    } catch (e) {
      console.warn('Resume extraction fallback:', e.message);
    }

    // 3. Save resume to DB
    const data = db.readEmployeeDB();
    const user = data.users.find(u => u.id === req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const resumeRecord = {
      id: 'res_' + Date.now(),
      userId: user.id,
      text: resumeText,
      role,
      mode,
      company: company || '',
      createdAt: new Date().toISOString()
    };
    data.resumes.push(resumeRecord);

    // 4. Update user profile with resume text
    if (!user.profile) user.profile = { personalDetails: {}, skills: [], experience: '', education: '', certifications: [], portfolioLinks: [], resumeUrl: '', completionPercentage: 10 };
    user.profile.resumeText = resumeText;
    user.profile.latestResumeId = resumeRecord.id;
    user.profile.latestResumeRole = role;
    user.profile.latestResumeDate = resumeRecord.createdAt;

    // 5. Auto-fill empty profile fields from extracted data
    if (extractedData.skills && Array.isArray(extractedData.skills) && (!user.profile.skills || user.profile.skills.length === 0)) {
      user.profile.skills = extractedData.skills.slice(0, 20);
    }
    if (extractedData.summary && (!user.profile.personalDetails?.summary || user.profile.personalDetails.summary === '')) {
      if (!user.profile.personalDetails) user.profile.personalDetails = {};
      user.profile.personalDetails.summary = extractedData.summary;
    }
    if (extractedData.experience && (!user.profile.experience || user.profile.experience === '')) {
      user.profile.experience = extractedData.experience;
    }
    if (extractedData.education && (!user.profile.education || user.profile.education === '')) {
      user.profile.education = extractedData.education;
    }

    // 6. Recalculate completion percentage
    let score = 15;
    if (user.profile.personalDetails?.phone) score += 15;
    if (user.profile.personalDetails?.summary) score += 15;
    if (user.profile.skills?.length > 0) score += 15;
    if (user.profile.experience) score += 15;
    if (user.profile.education) score += 15;
    if (user.profile.certifications?.length > 0) score += 10;
    user.profile.completionPercentage = Math.min(100, score);

    // 7. Track usage stats
    if (!user.stats) user.stats = { savedJobs: 0, atsChecks: 0, resumesBuilt: 0 };
    user.stats.resumesBuilt = (user.stats.resumesBuilt || 0) + 1;

    db.writeEmployeeDB(data);
    res.json({ resume: resumeText, profileUpdated: true, extracted: extractedData });
  } catch (err) {
    console.error('Resume generate error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/resume/download', authenticateEmployee, (req, res) => {
  // Enforce plan limits
  resetDailyLimits(req.user);
  if (!isWithinLimit(req.user, 'resumeDownloadsPerDay')) {
    return res.status(403).json({ error: UPGRADE_MESSAGES.resumeDownload, upgrade: true });
  }

  const data = db.readEmployeeDB();
  const user = data.users.find(u => u.id === req.user.id);
  if (user) {
    if (!user.usage) user.usage = {};
    user.usage.resumeDownloadsToday = (user.usage.resumeDownloadsToday || 0) + 1;
    db.writeEmployeeDB(data);
  }
  res.json({ success: true });
});

// ── LATEST JOBS (Personalized Feed + External) ───
app.get('/api/latest-jobs', optionalEmployeeAuth, async (req, res) => {
  const { title, location, skills, type, industry } = req.query;
  const employerData = db.readEmployerDB();
  let localJobs = employerData.jobs.filter(j => j.status === 'active');

  // Query-based filtering
  if (title) {
    const words = title.toLowerCase().split(/\s+/).filter(w => w.length > 1);
    if (words.length > 0) {
      localJobs = localJobs.filter(j => {
        const haystack = [j.title, j.department || '', j.description || '', ...(j.skills || [])].join(' ').toLowerCase();
        return words.some(w => haystack.includes(w));
      });
    }
  }
  if (location) {
    const q = location.toLowerCase().trim();
    const broadTerms = ['india', 'anywhere', 'all', 'any', 'all india', 'pan india'];
    if (!broadTerms.includes(q)) {
      localJobs = localJobs.filter(j => (j.location || '').toLowerCase().includes(q) ||
        (q.includes('remote') && (j.workMode || '').toLowerCase() === 'remote'));
    }
  }
  if (type) {
    const q = type.toLowerCase();
    localJobs = localJobs.filter(j => (j.type || '').toLowerCase().includes(q));
  }

  // Build user skill set for matching
  let userSkills = [];
  let interestsUsed = {};

  if (req.user) {
    userSkills = (req.user.profile?.skills || []).map(s => s.toLowerCase());
    interestsUsed.skills = userSkills;
    if (req.user.profile?.latestResumeRole) {
      interestsUsed.titles = [req.user.profile.latestResumeRole.toLowerCase()];
    }
  }
  if (skills) {
    const extraSkills = skills.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    userSkills = [...new Set([...userSkills, ...extraSkills])];
    interestsUsed.skills = userSkills;
  }

  // Map local jobs with priority boost
  const localResults = localJobs.map(j => {
    const company = employerData.employers.find(e => e.id === j.companyId);
    let matchScore = 75;

    if (userSkills.length > 0 && j.skills && j.skills.length > 0) {
      const matches = j.skills.filter(s => userSkills.some(us => s.toLowerCase().includes(us) || us.includes(s.toLowerCase())));
      matchScore = Math.max(55, Math.round((matches.length / j.skills.length) * 100));
    }
    if (interestsUsed.titles && interestsUsed.titles.length > 0) {
      if (interestsUsed.titles.some(t => j.title.toLowerCase().includes(t) || t.includes(j.title.toLowerCase()))) {
        matchScore = Math.min(100, matchScore + 15);
      }
    }
    matchScore = Math.min(100, matchScore + 10); // priority boost

    return {
      id: j.id,
      employer_name: j.companyName || j.employerName || (company ? company.companyName : 'Company'),
      job_title: j.title,
      job_city: j.location || 'Remote',
      job_employment_type: j.type || 'Full-time',
      job_min_salary: j.salary || '',
      job_apply_link: j.job_apply_link || j.applyLink || j.applyUrl || '#',
      jobSource: j.jobSource || (j.postedBy === 'admin' ? 'admin' : 'recruiter'),
      job_required_skills: j.skills || [],
      featured: matchScore >= 85,
      matchScore,
      department: j.department || '',
      description: j.description || '',
      portal: 'JobSyncAI',
      source: 'local'
    };
  });

  // ── External JSearch jobs ──
  let externalResults = [];
  if (JSEARCH_KEY) {
    try {
      const query = title || 'software developer';
      const jsearchQuery = `${query}${location ? ' in ' + location : ' in India'}`;
      const jsearchRes = await axios.get('https://jsearch.p.rapidapi.com/search', {
        params: { query: jsearchQuery, page: '1', num_pages: '10', date_posted: 'week' },
        headers: { 'x-rapidapi-key': JSEARCH_KEY, 'x-rapidapi-host': 'jsearch.p.rapidapi.com' },
        timeout: 20000
      });

      const apiJobs = jsearchRes.data?.data || [];
      externalResults = apiJobs.map(j => {
        let matchScore = 60;
        const jobText = [j.job_title || '', j.job_description || '', ...(j.job_required_skills?.slice(0, 10) || [])].join(' ').toLowerCase();
        if (userSkills.length > 0) {
          const matched = userSkills.filter(s => jobText.includes(s));
          matchScore = Math.max(50, Math.min(88, 50 + Math.round((matched.length / userSkills.length) * 38)));
        }
        if (title && (j.job_title || '').toLowerCase().includes(title.toLowerCase())) {
          matchScore = Math.min(92, matchScore + 8);
        }

        let salary = '';
        if (j.job_min_salary && j.job_max_salary) {
          const currency = j.job_salary_currency || 'USD';
          const period = j.job_salary_period === 'YEAR' ? '/yr' : j.job_salary_period === 'MONTH' ? '/mo' : '';
          salary = `${currency} ${Math.round(j.job_min_salary).toLocaleString()} – ${Math.round(j.job_max_salary).toLocaleString()}${period}`;
        }

        let posted = '';
        if (j.job_posted_at_datetime_utc) {
          const diff = Date.now() - new Date(j.job_posted_at_datetime_utc).getTime();
          const hrs = Math.floor(diff / 3600000);
          if (hrs < 1) posted = 'Just now';
          else if (hrs < 24) posted = `${hrs}h ago`;
          else posted = `${Math.floor(hrs / 24)}d ago`;
        }

        return {
          id: j.job_id || 'ext_' + Math.random().toString(36).slice(2),
          employer_name: j.employer_name || 'Company',
          job_title: j.job_title || 'Untitled',
          job_city: j.job_city ? `${j.job_city}, ${j.job_country || ''}`.trim() : (j.job_country || 'Remote'),
          job_employment_type: j.job_employment_type || '',
          job_min_salary: salary,
          job_apply_link: resolveJsearchApplyLink(j),
          job_required_skills: (j.job_required_skills || []).slice(0, 8),
          featured: false,
          matchScore,
          posted,
          portal: j.job_publisher || 'External',
          source: 'jsearch'
        };
      }).filter(j => isRealApplyUrl(j.job_apply_link));

      // Filter by type if specified
      if (type) {
        const q = type.toLowerCase();
        externalResults = externalResults.filter(j => (j.job_employment_type || '').toLowerCase().includes(q));
      }

      console.log(`✅ Latest: JSearch returned ${externalResults.length} jobs`);
    } catch (err) {
      console.warn('⚠️ Latest: JSearch API error:', err.message);
    }
  }

  // Merge: local first
  localResults.sort((a, b) => b.matchScore - a.matchScore);
  externalResults.sort((a, b) => b.matchScore - a.matchScore);
  const merged = [...localResults, ...externalResults].slice(0, 100);

  res.json({
    jobs: merged,
    interestsUsed,
    isPremium: true,
    localCount: localResults.length,
    externalCount: externalResults.length
  });
});

// ── EMPLOYER PORTAL APIs ──────────────────────────
app.post('/api/employer/auth/signup', (req, res) => {
  const { companyName, email, password } = req.body;
  if (!companyName || !email || !password) return res.status(400).json({ error: 'Missing fields' });

  const data = db.readEmployerDB();
  const normalized = email.trim().toLowerCase();
  if (data.employers.some(e => e.email === normalized)) {
    return res.status(400).json({ error: 'Company already exists' });
  }

  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  pendingSignups[normalized] = {
    companyName,
    password,
    otp,
    expiresAt: Date.now() + 5 * 60 * 1000
  };

  console.log(`[SECURITY OTP] Employer Signup OTP for ${normalized}: ${otp}`);

  res.json({ mfaRequired: true, email: normalized, otp, action: 'signup' });
});

app.post('/api/employer/auth/verify-signup-otp', (req, res) => {
  const { email, otp } = req.body;
  const normalized = String(email || '').trim().toLowerCase();
  const record = pendingSignups[normalized];

  if (!record || record.otp !== String(otp).trim() || Date.now() > record.expiresAt) {
    return res.status(401).json({ error: 'Invalid or expired OTP' });
  }

  delete pendingSignups[normalized];

  const data = db.readEmployerDB();
  if (data.employers.some(e => e.email === normalized)) {
    return res.status(400).json({ error: 'Company already exists' });
  }

  const employer = {
    id: 'emp_' + Date.now(),
    companyName: record.companyName,
    email: normalized,
    passwordHash: db.hashPasswordSecure(record.password),
    verified: false,
    verificationBadge: false,
    profile: { logo: '', description: '', industry: 'Tech / IT', website: '', socialLinks: {}, size: '1-10 employees', location: '' },
    plan: 'starter',
    subscription: { planId: 'employer_starter', status: 'active', startDate: new Date().toISOString(), endDate: null },
    createdAt: new Date().toISOString()
  };
  data.employers.push(employer);
  db.writeEmployerDB(data);

  const token = db.generateToken();
  data.tokens[token] = employer.id;
  db.writeEmployerDB(data);

  // Trigger Admin notification
  triggerNotification('admin1', 'New Employer Registration 🏢', `New employer registered: ${employer.companyName} (${employer.email})`, 'INFO', 'New employer registrations', employer.id, 'MEDIUM', 'admin');

  res.json({ token, employer });
});

app.post('/api/employer/auth/login', (req, res) => {
  const { email, password } = req.body;
  const normalized = String(email || '').trim().toLowerCase();

  const limitStatus = checkRateLimit(normalized);
  if (limitStatus.limited) {
    return res.status(429).json({ error: limitStatus.message });
  }

  const data = db.readEmployerDB();
  let user = data.employers.find(e => e.email === normalized);
  let type = 'owner';
  if (!user) {
    user = data.team.find(t => t.email === normalized);
    type = 'team';
  }
  if (!user || !db.verifyPassword(password, user.passwordHash)) {
    recordLoginAttempt(normalized, false);
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  recordLoginAttempt(normalized, true);

  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  pendingOtps[normalized] = {
    userId: user.id,
    type,
    otp,
    expiresAt: Date.now() + 5 * 60 * 1000
  };

  console.log(`[SECURITY OTP] Employer Login OTP for ${normalized}: ${otp}`);

  res.json({ mfaRequired: true, email: normalized, otp, action: 'login' });
});

app.post('/api/employer/auth/verify-otp', (req, res) => {
  const { email, otp } = req.body;
  const normalized = String(email || '').trim().toLowerCase();
  const record = pendingOtps[normalized];

  if (!record || record.otp !== String(otp).trim() || Date.now() > record.expiresAt) {
    return res.status(401).json({ error: 'Invalid or expired OTP' });
  }

  delete pendingOtps[normalized];

  const data = db.readEmployerDB();
  let user = data.employers.find(e => e.id === record.userId);
  if (!user) {
    user = data.team.find(t => t.id === record.userId);
  }
  if (!user) return res.status(401).json({ error: 'User not found' });

  const token = db.generateToken();
  data.tokens[token] = user.id;
  db.writeEmployerDB(data);

  res.json({ token, type: record.type, user });
});

app.get('/api/employer/auth/google/config', (req, res) => {
  res.json({
    enabled: !!process.env.GOOGLE_CLIENT_ID,
    clientId: process.env.GOOGLE_CLIENT_ID || ''
  });
});

app.post('/api/employer/auth/google', async (req, res) => {
  let email = req.body.email;
  let companyName = req.body.companyName;

  if (req.body.credential) {
    try {
      const verifyRes = await axios.get(`https://oauth2.googleapis.com/tokeninfo?id_token=${req.body.credential}`);
      email = verifyRes.data.email;
      companyName = verifyRes.data.name; // fallback name to companyName
    } catch (err) {
      console.error('Google token verification failed:', err.message);
      return res.status(400).json({ error: 'Google authentication failed: Invalid token' });
    }
  }

  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return res.status(400).json({ error: 'Email is required' });

  const limitStatus = checkRateLimit(normalized);
  if (limitStatus.limited) {
    return res.status(429).json({ error: limitStatus.message });
  }

  const data = db.readEmployerDB();
  let user = data.employers.find(e => e.email === normalized);
  let type = 'owner';
  if (!user) {
    user = data.team.find(t => t.email === normalized);
    type = 'team';
  }

  if (!user) {
    // Sign up as a new Google Employer
    user = {
      id: 'emp_' + Date.now(),
      companyName: companyName || 'Google Partner Company',
      email: normalized,
      passwordHash: db.hashPasswordSecure('google_oauth_dummy'),
      verified: false,
      verificationBadge: false,
      profile: { logo: '', description: '', industry: 'Tech / IT', website: '', socialLinks: {}, size: '1-10 employees', location: '' },
      plan: 'starter',
      subscription: { planId: 'employer_starter', status: 'active', startDate: new Date().toISOString(), endDate: null },
      createdAt: new Date().toISOString(),
      authProvider: 'google'
    };
    data.employers.push(user);
    db.writeEmployerDB(data);
    type = 'owner';
  }

  recordLoginAttempt(normalized, true);

  const token = db.generateToken();
  data.tokens[token] = user.id;
  db.writeEmployerDB(data);

  res.json({ token, type, user });
});





app.get('/api/employer/me', authenticateEmployer, (req, res) => {
  res.json({ company: req.user, teamMember: req.teamMember });
});

app.put('/api/employer/profile', authenticateEmployer, (req, res) => {
  const { companyName, profile } = req.body;
  const data = db.readEmployerDB();
  const employer = data.employers.find(e => e.id === req.companyId);
  if (!employer) return res.status(404).json({ error: 'Employer not found' });

  if (companyName) employer.companyName = companyName;
  if (profile) employer.profile = { ...employer.profile, ...profile };
  db.writeEmployerDB(data);

  res.json({ company: employer });
});

app.get('/api/employer/jobs', authenticateEmployer, (req, res) => {
  const data = db.readEmployerDB();
  const companyJobs = data.jobs.filter(j => j.companyId === req.companyId);
  res.json(companyJobs);
});

app.post('/api/employer/jobs', authenticateEmployer, requireEmployerPermission('jobs:write'), (req, res) => {
  const { title, department, experience, skills, salary, location, workMode, type, description, benefits, openings } = req.body;
  if (!title || !description) return res.status(400).json({ error: 'Title and description required' });

  const data = db.readEmployerDB();
  const planLimits = { starter: 5, growth: 25, enterprise: Infinity };
  const currentCount = data.jobs.filter(j => j.companyId === req.companyId && j.status === 'active').length;
  if (currentCount >= planLimits[req.user.plan || 'starter']) {
    return res.status(403).json({ error: `Limit reached.` });
  }

  const job = {
    id: 'job_' + Date.now(),
    companyId: req.companyId,
    postedBy: req.teamMember ? req.teamMember.id : 'owner',
    jobSource: 'recruiter',
    title,
    department: department || 'Engineering',
    experience: experience || 'Fresher',
    skills: Array.isArray(skills) ? skills : (skills ? skills.split(',').map(s=>s.trim()) : []),
    salary: salary || 'Not Specified',
    location: location || 'Remote',
    workMode: workMode || 'remote',
    type: type || 'Full-Time',
    description,
    benefits: benefits || '',
    openings: openings ? parseInt(openings) : 1,
    status: 'active',
    viewsCount: 0,
    createdAt: new Date().toISOString()
  };
  data.jobs.push(job);
  db.writeEmployerDB(data);
  res.json(job);
});

app.put('/api/employer/jobs/:id', authenticateEmployer, requireEmployerPermission('jobs:write'), (req, res) => {
  const data = db.readEmployerDB();
  const job = data.jobs.find(j => j.id === req.params.id && j.companyId === req.companyId);
  if (!job) return res.status(404).json({ error: 'Job not found' });

  const fields = ['title', 'department', 'experience', 'skills', 'salary', 'location', 'workMode', 'type', 'description', 'benefits', 'openings', 'status'];
  fields.forEach(f => {
    if (req.body[f] !== undefined) {
      if (f === 'skills' && !Array.isArray(req.body[f])) {
        job[f] = req.body[f].split(',').map(s=>s.trim());
      } else {
        job[f] = req.body[f];
      }
    }
  });

  db.writeEmployerDB(data);
  res.json(job);
});

app.delete('/api/employer/jobs/:id', authenticateEmployer, requireEmployerPermission('jobs:delete'), (req, res) => {
  const data = db.readEmployerDB();
  data.jobs = data.jobs.filter(j => !(j.id === req.params.id && j.companyId === req.companyId));
  db.writeEmployerDB(data);
  res.json({ success: true });
});

app.get('/api/employer/applicants', authenticateEmployer, requireEmployerPermission('applicants:read'), (req, res) => {
  const data = db.readEmployerDB();
  const companyApplicants = data.applicants.filter(a => a.companyId === req.companyId);
  const employeeData = db.readEmployeeDB();
  const enriched = companyApplicants.map(a => {
    const results = (employeeData.assessment_results || []).filter(r => r.userId === a.employeeId);
    const assessmentScores = results.map(r => {
      const assess = (employeeData.assessments || []).find(ast => ast.id === r.assessmentId);
      return {
        title: assess?.title || 'Unknown Assessment',
        score: r.score,
        date: r.completedAt
      };
    });
    return { ...a, assessmentScores };
  });
  res.json(enriched);
});

app.put('/api/employer/applicants/:id/status', authenticateEmployer, requireEmployerPermission('applicants:write'), (req, res) => {
  const { pipelineStatus } = req.body;
  const employerData = db.readEmployerDB();
  const applicant = employerData.applicants.find(a => a.id === req.params.id && a.companyId === req.companyId);
  if (!applicant) return res.status(404).json({ error: 'Applicant not found' });

  applicant.pipelineStatus = pipelineStatus;
  db.writeEmployerDB(employerData);

  // Sync status back to Employee DB applications
  const employeeData = db.readEmployeeDB();
  const appRecord = employeeData.applications.find(a => a.userId === applicant.employeeId && a.jobId === applicant.jobId);
  if (appRecord) {
    appRecord.status = pipelineStatus;
    db.writeEmployeeDB(employeeData);
  }

  // Trigger Seeker status update notifications
  const job = employerData.jobs.find(j => j.id === applicant.jobId);
  const jobTitle = job ? job.title : 'Job Role';

  if (pipelineStatus === 'viewed') {
    triggerNotification(applicant.employeeId, 'Resume Viewed 👀', `A recruiter viewed your resume for ${jobTitle}.`, 'INFO', 'Application Viewed', applicant.jobId, 'LOW', 'user');
  } else if (pipelineStatus === 'shortlisted') {
    triggerNotification(applicant.employeeId, 'Application Shortlisted 🌟', `Congratulations! Your application for ${jobTitle} has been shortlisted by the recruiter.`, 'SUCCESS', 'Shortlisted', applicant.jobId, 'HIGH', 'user');
  } else if (pipelineStatus === 'rejected') {
    triggerNotification(applicant.employeeId, 'Application Update 📝', `Update regarding your application for ${jobTitle}: Not shortlisted at this time.`, 'WARNING', 'Rejected', applicant.jobId, 'MEDIUM', 'user');
  } else if (pipelineStatus === 'interview') {
    triggerNotification(applicant.employeeId, 'Interview Scheduled 🗓️', `An interview has been scheduled for ${jobTitle}. Check your dashboard for details.`, 'INFO', 'Interview scheduled', applicant.jobId, 'HIGH', 'user');
  } else if (pipelineStatus === 'offer' || pipelineStatus === 'hired') {
    triggerNotification(applicant.employeeId, 'Offer Letter Received! 🎉', `You have received an offer for the ${jobTitle} position!`, 'SUCCESS', 'Offer letter received', applicant.jobId, 'URGENT', 'user');
  }

  res.json({ success: true, applicant });
});

app.post('/api/employer/applicants/:id/comments', authenticateEmployer, requireEmployerPermission('applicants:write'), (req, res) => {
  const { text } = req.body;
  const data = db.readEmployerDB();
  const applicant = data.applicants.find(a => a.id === req.params.id && a.companyId === req.companyId);
  if (!applicant) return res.status(404).json({ error: 'Applicant not found' });

  const comment = {
    author: req.teamMember ? req.teamMember.name : 'Owner',
    role: req.teamMember ? req.teamMember.role : 'Admin',
    text,
    date: new Date().toISOString()
  };
  applicant.comments = applicant.comments || [];
  applicant.comments.push(comment);
  db.writeEmployerDB(data);
  res.json({ success: true, comment });
});

app.post('/api/employer/applicants/:id/interviews', authenticateEmployer, requireEmployerPermission('applicants:write'), (req, res) => {
  const { date, type, notes } = req.body;
  const data = db.readEmployerDB();
  const applicant = data.applicants.find(a => a.id === req.params.id && a.companyId === req.companyId);
  if (!applicant) return res.status(404).json({ error: 'Applicant not found' });

  const interview = {
    date,
    type: type || 'Video Call',
    notes: notes || '',
    feedback: ''
  };
  applicant.interviews = applicant.interviews || [];
  applicant.interviews.push(interview);
  db.writeEmployerDB(data);

  // Trigger Seeker notification
  const job = data.jobs.find(j => j.id === applicant.jobId);
  const jobTitle = job ? job.title : 'Job Role';
  triggerNotification(applicant.employeeId, 'Interview Scheduled 🗓️', `An interview has been scheduled for ${jobTitle} on ${new Date(date).toLocaleString()}.`, 'SUCCESS', 'Interview scheduled', applicant.jobId, 'HIGH', 'user');

  res.json({ success: true, interview });
});

app.post('/api/employer/applicants/:id/messages', authenticateEmployer, requireEmployerPermission('applicants:write'), (req, res) => {
  const { text } = req.body;
  const data = db.readEmployerDB();
  const applicant = data.applicants.find(a => a.id === req.params.id && a.companyId === req.companyId);
  if (!applicant) return res.status(404).json({ error: 'Applicant not found' });

  const message = {
    sender: 'recruiter',
    text,
    timestamp: new Date().toISOString()
  };
  applicant.messages = applicant.messages || [];
  applicant.messages.push(message);
  db.writeEmployerDB(data);

  // Trigger Seeker notification
  const job = data.jobs.find(j => j.id === applicant.jobId);
  const jobTitle = job ? job.title : 'Job Role';
  triggerNotification(applicant.employeeId, 'New Message from Recruiter 💬', `New message regarding your application for ${jobTitle}: "${text.substring(0, 40)}${text.length > 40 ? '...' : ''}"`, 'INFO', 'Recruiter message received', applicant.jobId, 'MEDIUM', 'user');

  res.json({ success: true, message });
});

app.put('/api/employer/applicants/:id/interviews/:index/feedback', authenticateEmployer, requireEmployerPermission('applicants:write'), (req, res) => {
  const { score, decision, notes } = req.body;
  const data = db.readEmployerDB();
  const applicant = data.applicants.find(a => a.id === req.params.id && a.companyId === req.companyId);
  if (!applicant) return res.status(404).json({ error: 'Applicant not found' });

  const idx = parseInt(req.params.index);
  if (!applicant.interviews || !applicant.interviews[idx]) {
    return res.status(404).json({ error: 'Interview not found' });
  }

  applicant.interviews[idx].feedback = { score, decision, notes };
  
  if (decision === 'proceed') {
    applicant.pipelineStatus = 'offer';
  } else if (decision === 'reject') {
    applicant.pipelineStatus = 'rejected';
  } else if (decision === 'next_round') {
    applicant.pipelineStatus = 'interview';
  }

  db.writeEmployerDB(data);
  res.json({ success: true, interview: applicant.interviews[idx] });
});


app.get('/api/employer/team', authenticateEmployer, requireEmployerPermission('team:manage'), (req, res) => {
  const data = db.readEmployerDB();
  const companyTeam = data.team.filter(t => t.companyId === req.companyId);
  res.json(companyTeam);
});

app.post('/api/employer/team', authenticateEmployer, requireEmployerPermission('team:manage'), (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !email || !password || !role) return res.status(400).json({ error: 'Missing fields' });

  const data = db.readEmployerDB();
  if (data.team.some(t => t.email === email.trim().toLowerCase())) {
    return res.status(400).json({ error: 'Email exists' });
  }

  const member = {
    id: 't_' + Date.now(),
    companyId: req.companyId,
    name,
    email: email.trim().toLowerCase(),
    passwordHash: db.hashPasswordSecure(password),
    role,
    permissions: ['jobs:write', 'applicants:read', 'applicants:write']
  };
  data.team.push(member);
  db.writeEmployerDB(data);
  res.json(member);
});

app.get('/api/employer/billing', authenticateEmployer, (req, res) => {
  const data = db.readEmployerDB();
  const activeJobs = data.jobs.filter(j => j.companyId === req.companyId && j.status === 'active').length;
  const teamMembers = data.team.filter(t => t.companyId === req.companyId).length;
  const plan = req.user.plan || 'starter';
  
  const limits = {
    starter: { jobs: 5, team: 2 },
    growth: { jobs: 25, team: 10 },
    enterprise: { jobs: Infinity, team: Infinity }
  };
  
  const planLimits = limits[plan] || limits.starter;
  
  res.json({
    plan: plan.toUpperCase(),
    activeJobs,
    maxJobs: planLimits.jobs === Infinity ? 'Unlimited' : planLimits.jobs,
    teamMembers,
    maxTeam: planLimits.team === Infinity ? 'Unlimited' : planLimits.team
  });
});

app.post('/api/employer/applicants/bulk-status', authenticateEmployer, requireEmployerPermission('applicants:write'), (req, res) => {
  const { ids, pipelineStatus } = req.body;
  if (!Array.isArray(ids) || ids.length === 0 || !pipelineStatus) {
    return res.status(400).json({ error: 'Invalid or missing fields' });
  }

  const employerData = db.readEmployerDB();
  const matchedApplicants = employerData.applicants.filter(a => ids.includes(a.id) && a.companyId === req.companyId);
  matchedApplicants.forEach(a => {
    a.pipelineStatus = pipelineStatus;
  });
  db.writeEmployerDB(employerData);

  const employeeData = db.readEmployeeDB();
  matchedApplicants.forEach(a => {
    const appRecord = employeeData.applications.find(app => app.userId === a.employeeId && app.jobId === a.jobId);
    if (appRecord) {
      appRecord.status = pipelineStatus;
    }
  });
  db.writeEmployeeDB(employeeData);

  res.json({ success: true, count: matchedApplicants.length });
});

// Helper for logging admin actions to db_admin.json
function logAdminAudit(adminId, action, details = {}) {
  try {
    const adminData = db.readAdminDB();
    adminData.auditLogs = adminData.auditLogs || [];
    adminData.auditLogs.unshift({
      id: 'audit_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      adminId,
      action,
      details,
      at: new Date().toISOString()
    });
    if (adminData.auditLogs.length > 100) {
      adminData.auditLogs = adminData.auditLogs.slice(0, 100);
    }
    db.writeAdminDB(adminData);
  } catch (err) {
    console.error('Audit logging failed:', err);
  }
}

// ── ADMIN PANEL APIs ──────────────────────────────
app.post('/api/admin/auth/login', (req, res) => {
  const { email, password } = req.body;
  const normalized = String(email || '').trim().toLowerCase();

  const limitStatus = checkRateLimit(normalized);
  if (limitStatus.limited) {
    return res.status(429).json({ error: limitStatus.message });
  }

  const data = db.readAdminDB();
  const admin = data.admins.find(a => a.email === normalized);
  if (!admin || !db.verifyPassword(password, admin.passwordHash)) {
    recordLoginAttempt(normalized, false);
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  recordLoginAttempt(normalized, true);

  const token = db.generateToken();
  data.adminTokens[token] = admin.id;
  db.writeAdminDB(data);

  logAdminAudit(admin.id, 'Login', { email: admin.email });

  res.json({ token, admin: { id: admin.id, name: admin.name, email: admin.email } });
});



app.get('/api/admin/me', authenticateAdmin, (req, res) => {
  res.json({ admin: req.admin });
});

app.get('/api/admin/plans', authenticateAdmin, (req, res) => {
  res.json({ plans: Object.values(plans.PLANS) });
});

// ── Staff management APIs ──
app.get('/api/admin/staff', authenticateAdmin, requirePermission('admin'), (req, res) => {
  const adminData = db.readAdminDB();
  const staff = adminData.admins.map(a => ({
    id: a.id,
    name: a.name,
    email: a.email,
    permissions: a.permissions || ['admin']
  }));
  res.json(staff);
});

app.post('/api/admin/staff', authenticateAdmin, requirePermission('admin'), (req, res) => {
  const { name, email, password, permissions } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, Email, and Password are required' });
  }

  const adminData = db.readAdminDB();
  const normalizedEmail = email.trim().toLowerCase();
  if (adminData.admins.some(a => a.email === normalizedEmail)) {
    return res.status(400).json({ error: 'An admin/employee with this email already exists' });
  }

  const newStaff = {
    id: 'admin_' + Date.now(),
    name: name.trim(),
    email: normalizedEmail,
    passwordHash: db.hashPasswordSecure(password),
    permissions: Array.isArray(permissions) ? permissions : ['admin']
  };

  adminData.admins.push(newStaff);
  db.writeAdminDB(adminData);
  logAdminAudit(req.admin.id, 'Create Staff/Employee', { staffId: newStaff.id, email: normalizedEmail });
  res.json({ success: true, staff: { id: newStaff.id, name: newStaff.name, email: newStaff.email, permissions: newStaff.permissions } });
});

app.put('/api/admin/staff/:id', authenticateAdmin, requirePermission('admin'), (req, res) => {
  const { name, email, password, permissions } = req.body;
  const adminData = db.readAdminDB();
  const staff = adminData.admins.find(a => a.id === req.params.id);
  if (!staff) return res.status(404).json({ error: 'Staff/Employee not found' });

  if (req.params.id === 'admin1' && req.admin.id !== 'admin1') {
    return res.status(403).json({ error: 'Only Super Admin can modify their own account' });
  }

  if (name) staff.name = name.trim();
  if (email) {
    const normalizedEmail = email.trim().toLowerCase();
    if (adminData.admins.some(a => a.email === normalizedEmail && a.id !== staff.id)) {
      return res.status(400).json({ error: 'Email already in use' });
    }
    staff.email = normalizedEmail;
  }
  if (password) {
    staff.passwordHash = db.hashPasswordSecure(password);
  }
  if (permissions) {
    staff.permissions = Array.isArray(permissions) ? permissions : ['admin'];
  }

  db.writeAdminDB(adminData);
  logAdminAudit(req.admin.id, 'Update Staff/Employee', { staffId: staff.id, name: staff.name });
  res.json({ success: true, staff: { id: staff.id, name: staff.name, email: staff.email, permissions: staff.permissions } });
});

app.delete('/api/admin/staff/:id', authenticateAdmin, requirePermission('admin'), (req, res) => {
  if (req.params.id === 'admin1') {
    return res.status(400).json({ error: 'The primary Super Admin cannot be deleted' });
  }

  const adminData = db.readAdminDB();
  const staffExists = adminData.admins.some(a => a.id === req.params.id);
  if (!staffExists) return res.status(404).json({ error: 'Staff/Employee not found' });

  adminData.admins = adminData.admins.filter(a => a.id !== req.params.id);
  
  adminData.adminTokens = adminData.adminTokens || {};
  Object.keys(adminData.adminTokens).forEach(token => {
    if (adminData.adminTokens[token] === req.params.id) {
      delete adminData.adminTokens[token];
    }
  });

  db.writeAdminDB(adminData);
  logAdminAudit(req.admin.id, 'Delete Staff/Employee', { staffId: req.params.id });
  res.json({ success: true });
});

app.get('/api/admin/users', authenticateAdmin, requirePermission('seekers_view'), (req, res) => {
  const empData = db.readEmployeeDB();
  const details = empData.users.map(u => ({
    id: u.id,
    name: u.name,
    email: u.email,
    plan: u.plan,
    role: u.role || 'user',
    permissions: u.permissions || [],
    createdAt: u.createdAt,
    profile: u.profile,
    subscription: u.subscription
  }));
  res.json(details);
});

app.put('/api/admin/users/:id', authenticateAdmin, requirePermission('seekers_edit'), (req, res) => {
  const { name, email, plan, role, resetUsage, subscription } = req.body;
  const empData = db.readEmployeeDB();
  const user = empData.users.find(u => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  if (name) user.name = name;
  if (email) user.email = email.trim().toLowerCase();
  if (role) user.role = role;
  if (plan) {
    user.plan = plan;
    if (plan === 'free') {
      user.subscription = { status: 'inactive', planId: null, endDate: null };
    } else if (!subscription) {
      user.subscription = {
        status: 'active',
        planId: plan,
        endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
      };
    }
  }
  if (subscription) {
    user.subscription = user.subscription || {};
    if (subscription.status) user.subscription.status = subscription.status;
    if (subscription.endDate !== undefined) {
      user.subscription.endDate = subscription.endDate;
    }
  }
  if (resetUsage) {
    user.usage = {
      atsChecksToday: 0,
      resumeGensToday: 0,
      lastResetDate: new Date().toISOString().split('T')[0]
    };
  }

  db.writeEmployeeDB(empData);
  logAdminAudit(req.admin.id, 'Modify User', { userId: user.id, name, email, plan, role });
  res.json({ success: true, user });
});

app.delete('/api/admin/users/:id', authenticateAdmin, requirePermission('seekers_delete'), (req, res) => {
  const empData = db.readEmployeeDB();
  empData.users = empData.users.filter(u => u.id !== req.params.id);
  db.writeEmployeeDB(empData);
  logAdminAudit(req.admin.id, 'Delete User', { userId: req.params.id });
  res.json({ success: true });
});

app.post('/api/admin/users/:id/reset-password', authenticateAdmin, requirePermission('seekers_edit'), (req, res) => {
  const { password } = req.body;
  if (!password || password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }
  const empData = db.readEmployeeDB();
  const user = empData.users.find(u => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  user.passwordHash = db.hashPasswordSecure(password);
  db.writeEmployeeDB(empData);
  logAdminAudit(req.admin.id, 'Reset User Password', { userId: user.id });
  res.json({ success: true });
});

app.post('/api/admin/users/:id/revoke-sessions', authenticateAdmin, requirePermission('seekers_edit'), (req, res) => {
  const empData = db.readEmployeeDB();
  const user = empData.users.find(u => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  empData.tokens = empData.tokens || {};
  Object.keys(empData.tokens).forEach(token => {
    if (empData.tokens[token] === user.id) {
      delete empData.tokens[token];
    }
  });

  db.writeEmployeeDB(empData);
  logAdminAudit(req.admin.id, 'Revoke User Sessions', { userId: user.id });
  res.json({ success: true });
});

app.get('/api/admin/employers', authenticateAdmin, requirePermission('employers_view'), (req, res) => {
  const empData = db.readEmployerDB();
  res.json(empData.employers);
});

app.put('/api/admin/employers/:id/verify', authenticateAdmin, requirePermission('employers_edit'), (req, res) => {
  const { verified, badge } = req.body;
  const empData = db.readEmployerDB();
  const employer = empData.employers.find(e => e.id === req.params.id);
  if (!employer) return res.status(404).json({ error: 'Employer not found' });

  if (verified !== undefined) employer.verified = verified;
  if (badge !== undefined) employer.verificationBadge = badge;
  db.writeEmployerDB(empData);
  logAdminAudit(req.admin.id, 'Verify Employer', { employerId: req.params.id, verified, badge });
  res.json({ success: true, employer });
});

app.put('/api/admin/employers/:id', authenticateAdmin, requirePermission('employers_edit'), (req, res) => {
  const { companyName, email, plan, verified, badge, profile, subscription } = req.body;
  const empData = db.readEmployerDB();
  const employer = empData.employers.find(e => e.id === req.params.id);
  if (!employer) return res.status(404).json({ error: 'Employer not found' });

  if (companyName) employer.companyName = companyName;
  if (email) employer.email = email.trim().toLowerCase();
  if (plan) employer.plan = plan;
  if (verified !== undefined) employer.verified = verified;
  if (badge !== undefined) employer.verificationBadge = badge;
  if (profile) employer.profile = { ...(employer.profile || {}), ...profile };
  if (subscription) employer.subscription = { ...(employer.subscription || {}), ...subscription };

  db.writeEmployerDB(empData);
  logAdminAudit(req.admin.id, 'Update Employer', { employerId: req.params.id, companyName: employer.companyName });
  res.json({ success: true, employer });
});

app.delete('/api/admin/employers/:id', authenticateAdmin, requirePermission('employers_delete'), (req, res) => {
  const empData = db.readEmployerDB();
  empData.employers = empData.employers.filter(e => e.id !== req.params.id);
  db.writeEmployerDB(empData);
  logAdminAudit(req.admin.id, 'Delete Employer', { employerId: req.params.id });
  res.json({ success: true });
});

app.get('/api/admin/jobs', authenticateAdmin, requirePermission('jobs_view'), (req, res) => {
  const employerData = db.readEmployerDB();
  res.json(employerData.jobs);
});

app.post('/api/admin/jobs', authenticateAdmin, requirePermission('jobs_edit'), (req, res) => {
  const title = req.body.title || req.body.job_title;
  const companyName = req.body.companyName || req.body.employer_name || req.body.company;
  const location = req.body.location || req.body.job_city;
  const type = req.body.type || req.body.job_employment_type;
  const department = req.body.department;
  const salary = req.body.salary || req.body.job_min_salary;
  const skills = req.body.skills || req.body.job_required_skills;
  const description = req.body.description || req.body.job_description;
  const applyLink = req.body.applyLink || req.body.job_apply_link || req.body.link;
  const postedBy = req.body.postedBy || 'admin';
  const companyId = req.body.companyId || 'emp1';

  if (!title || !companyName || !location) {
    return res.status(400).json({ error: 'Title, Company Name, and Location are required' });
  }

  const employerData = db.readEmployerDB();
  const newJob = {
    id: 'j_' + Date.now(),
    companyId: companyId,
    postedBy: postedBy,
    jobSource: postedBy === 'admin' ? 'admin' : 'recruiter',
    title,
    employerName: companyName,
    companyName,
    location,
    type: type || 'Full-Time',
    department: department || 'General',
    salary: salary || 'Not Specified',
    skills: Array.isArray(skills) ? skills : (skills ? String(skills).split(',').map(s => s.trim()).filter(Boolean) : []),
    description: description || '',
    applyLink: applyLink || '#',
    job_apply_link: applyLink || '#',
    status: 'active',
    viewsCount: 0,
    createdAt: new Date().toISOString()
  };

  employerData.jobs = employerData.jobs || [];
  employerData.jobs.push(newJob);
  db.writeEmployerDB(employerData);

  logAdminAudit(req.admin.id, 'Create Job', { jobId: newJob.id, title });
  res.json(newJob);
});

app.put('/api/admin/jobs/:id/status', authenticateAdmin, requirePermission('jobs_edit'), (req, res) => {
  const { status } = req.body;
  const employerData = db.readEmployerDB();
  const job = employerData.jobs.find(j => j.id === req.params.id);
  if (!job) return res.status(404).json({ error: 'Job not found' });

  job.status = status;
  db.writeEmployerDB(employerData);
  logAdminAudit(req.admin.id, 'Modify Job Status', { jobId: req.params.id, status });
  res.json({ success: true, job });
});

app.put('/api/admin/jobs/:id', authenticateAdmin, requirePermission('jobs_edit'), (req, res) => {
  const { title, companyName, location, type, department, salary, skills, description, postedBy, companyId } = req.body;
  const applyLinkVal = req.body.applyLink || req.body.job_apply_link || req.body.link;
  const employerData = db.readEmployerDB();
  const job = employerData.jobs.find(j => j.id === req.params.id);
  if (!job) return res.status(404).json({ error: 'Job not found' });

  if (title) job.title = title;
  if (companyName) {
    job.companyName = companyName;
    job.employerName = companyName;
  }
  if (location) job.location = location;
  if (type) job.type = type;
  if (department) job.department = department;
  if (salary) job.salary = salary;
  if (skills) {
    job.skills = Array.isArray(skills) ? skills : String(skills).split(',').map(s => s.trim()).filter(Boolean);
  }
  if (description !== undefined) job.description = description;
  if (postedBy) {
    job.postedBy = postedBy;
    job.jobSource = postedBy === 'admin' ? 'admin' : 'recruiter';
  }
  if (companyId) job.companyId = companyId;
  if (applyLinkVal !== undefined) {
    job.applyLink = applyLinkVal || '#';
    job.job_apply_link = applyLinkVal || '#';
  }

  db.writeEmployerDB(employerData);
  logAdminAudit(req.admin.id, 'Update Job', { jobId: job.id, title: job.title });
  res.json({ success: true, job });
});


app.delete('/api/admin/jobs/:id', authenticateAdmin, requirePermission('jobs_delete'), (req, res) => {
  const employerData = db.readEmployerDB();
  employerData.jobs = (employerData.jobs || []).filter(j => j.id !== req.params.id);
  db.writeEmployerDB(employerData);
  logAdminAudit(req.admin.id, 'Delete Job', { jobId: req.params.id });
  res.json({ success: true });
});

app.get('/api/admin/coupons', authenticateAdmin, requirePermission('admin'), (req, res) => {
  const data = db.readAdminDB();
  res.json(data.coupons || []);
});

app.post('/api/admin/coupons', authenticateAdmin, requirePermission('admin'), (req, res) => {
  const { code, discountPercent, expiryDate } = req.body;
  const data = db.readAdminDB();
  const coupon = { code: code.toUpperCase(), discountPercent: parseInt(discountPercent), active: true, expiryDate };
  data.coupons = data.coupons || [];
  data.coupons.push(coupon);
  db.writeAdminDB(data);
  logAdminAudit(req.admin.id, 'Create Coupon', { code: coupon.code, discountPercent });
  res.json(coupon);
});

app.delete('/api/admin/coupons/:code', authenticateAdmin, requirePermission('admin'), (req, res) => {
  const code = req.params.code.toUpperCase();
  const data = db.readAdminDB();
  const couponExists = (data.coupons || []).some(c => c.code === code);
  if (!couponExists) return res.status(404).json({ error: 'Coupon not found' });

  data.coupons = data.coupons.filter(c => c.code !== code);
  db.writeAdminDB(data);
  logAdminAudit(req.admin.id, 'Delete Coupon', { code });
  res.json({ success: true });
});

app.get('/api/admin/blogs', authenticateAdmin, requirePermission('blogs'), (req, res) => {
  const data = db.readAdminDB();
  res.json(data.blogs);
});

app.post('/api/admin/blogs', authenticateAdmin, requirePermission('blogs'), (req, res) => {
  const { title, desc, author, tags, image } = req.body;
  const data = db.readAdminDB();
  const blog = {
    id: 'b_' + Date.now(),
    title,
    desc,
    author: author || 'Admin',
    tags: tags || 'AI, Career',
    image: image || 'https://images.unsplash.com/photo-1486312338219-ce68d2c6f44d?w=400&q=80',
    date: new Date().toISOString()
  };
  data.blogs.push(blog);
  db.writeAdminDB(data);
  logAdminAudit(req.admin.id, 'Create Blog', { title });
  res.json(blog);
});

app.delete('/api/admin/blogs/:id', authenticateAdmin, requirePermission('blogs'), (req, res) => {
  const data = db.readAdminDB();
  data.blogs = data.blogs.filter(b => b.id !== req.params.id);
  db.writeAdminDB(data);
  logAdminAudit(req.admin.id, 'Delete Blog', { blogId: req.params.id });
  res.json({ success: true });
});

app.get('/api/admin/tickets', authenticateAdmin, requirePermission('tickets'), (req, res) => {
  const data = db.readAdminDB();
  res.json(data.tickets || []);
});

app.put('/api/admin/tickets/:id', authenticateAdmin, requirePermission('tickets'), (req, res) => {
  const { status, reply } = req.body;
  const data = db.readAdminDB();
  const ticket = data.tickets.find(t => t.id === req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

  if (status) ticket.status = status;
  if (reply) {
    ticket.replies = ticket.replies || [];
    ticket.replies.push({ author: 'Admin Support', text: reply, date: new Date().toISOString() });
  }
  db.writeAdminDB(data);
  logAdminAudit(req.admin.id, 'Modify Ticket', { ticketId: req.params.id, status, replied: !!reply });
  res.json(ticket);
});

app.get('/api/admin/stats', authenticateAdmin, (req, res) => {
  const empData = db.readEmployeeDB();
  const employerData = db.readEmployerDB();
  const adminData = db.readAdminDB();

  const totalUsers = empData.users.length;
  const totalEmployers = employerData.employers.length;
  const totalJobs = employerData.jobs.length;
  const activeJobs = employerData.jobs.filter(j => j.status === 'active').length;
  const premiumUsers = empData.users.filter(u => u.plan === 'premium' || u.plan?.startsWith('premium_')).length;

  // Calculate trends for past 6 months
  const months = [];
  const seekerGrowth = [];
  const employerGrowth = [];
  const revenueHistory = [];

  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const monthLabel = d.toLocaleString('default', { month: 'short', year: '2-digit' });
    months.push(monthLabel);

    // End of that month
    const endOfMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59);

    // Count seekers registered up to end of that month
    const seekersCount = empData.users.filter(u => new Date(u.createdAt || 0) <= endOfMonth).length;
    seekerGrowth.push(seekersCount);

    // Count employers registered up to end of that month
    const employersCount = employerData.employers.filter(e => new Date(e.createdAt || 0) <= endOfMonth).length;
    employerGrowth.push(employersCount);

    // Simulated revenue for that month (e.g. active premium users during that month)
    const premiumCount = empData.users.filter(u => {
      const isPremium = u.plan === 'premium' || u.plan?.startsWith('premium_');
      const regBefore = new Date(u.createdAt || 0) <= endOfMonth;
      return isPremium && regBefore;
    }).length;
    revenueHistory.push(premiumCount * 999);
  }

  res.json({
    totalUsers,
    totalEmployers,
    totalJobs,
    activeJobs,
    totalBlogs: (adminData.blogs || []).length,
    activeSessions: Object.keys(empData.tokens || {}).length,
    adminCount: (adminData.admins || []).length,
    revenue: premiumUsers * 999,
    premiumUsers,
    freeUsers: totalUsers - premiumUsers,
    trends: {
      labels: months,
      seekers: seekerGrowth,
      employers: employerGrowth,
      revenue: revenueHistory
    }
  });
});

app.get('/api/admin/settings', authenticateAdmin, requirePermission('admin'), (req, res) => {
  const data = db.readAdminDB();
  res.json(data.settings || {});
});

app.put('/api/admin/settings', authenticateAdmin, requirePermission('admin'), (req, res) => {
  const { maintenanceMode, supportEmail, freeAtsLimit, freeCoverLetterLimit, freeResumeLimit } = req.body;
  const data = db.readAdminDB();
  
  data.settings = data.settings || {};
  if (maintenanceMode !== undefined) data.settings.maintenanceMode = !!maintenanceMode;
  if (supportEmail !== undefined) data.settings.supportEmail = String(supportEmail);
  if (freeAtsLimit !== undefined) data.settings.freeAtsLimit = parseInt(freeAtsLimit) || 0;
  if (freeCoverLetterLimit !== undefined) data.settings.freeCoverLetterLimit = parseInt(freeCoverLetterLimit) || 0;
  if (freeResumeLimit !== undefined) data.settings.freeResumeLimit = parseInt(freeResumeLimit) || 0;

  db.writeAdminDB(data);
  logAdminAudit(req.admin.id, 'Update Global Settings', data.settings);
  res.json({ success: true, settings: data.settings });
});

app.post('/api/admin/users/bulk-delete', authenticateAdmin, requirePermission('seekers_delete'), (req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ error: 'Invalid or empty IDs array' });

  const empData = db.readEmployeeDB();
  empData.users = empData.users.filter(u => !ids.includes(u.id));
  db.writeEmployeeDB(empData);
  logAdminAudit(req.admin.id, 'Bulk Delete Users', { count: ids.length });
  res.json({ success: true });
});

app.post('/api/admin/employers/bulk-delete', authenticateAdmin, requirePermission('employers_delete'), (req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ error: 'Invalid or empty IDs array' });

  const empData = db.readEmployerDB();
  empData.employers = empData.employers.filter(e => !ids.includes(e.id));
  db.writeEmployerDB(empData);
  logAdminAudit(req.admin.id, 'Bulk Delete Employers', { count: ids.length });
  res.json({ success: true });
});

app.post('/api/admin/employers/bulk-verify', authenticateAdmin, requirePermission('employers_edit'), (req, res) => {
  const { ids, verified, badge } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ error: 'Invalid or empty IDs array' });

  const empData = db.readEmployerDB();
  empData.employers.forEach(e => {
    if (ids.includes(e.id)) {
      if (verified !== undefined) e.verified = verified;
      if (badge !== undefined) e.verificationBadge = badge;
    }
  });
  db.writeEmployerDB(empData);
  logAdminAudit(req.admin.id, 'Bulk Verify Employers', { count: ids.length, verified, badge });
  res.json({ success: true });
});

app.post('/api/admin/jobs/bulk-status', authenticateAdmin, requirePermission('jobs_edit'), (req, res) => {
  const { ids, status, action } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ error: 'Invalid or empty IDs array' });

  const employerData = db.readEmployerDB();
  if (action === 'delete') {
    const perms = req.admin.permissions || [];
    if (req.admin.id !== 'admin1' && !perms.includes('admin') && !perms.includes('jobs_delete')) {
      return res.status(403).json({ error: 'Forbidden: Insufficient privileges to delete jobs.' });
    }
    employerData.jobs = (employerData.jobs || []).filter(j => !ids.includes(j.id));
    logAdminAudit(req.admin.id, 'Bulk Delete Jobs', { count: ids.length });
  } else {
    employerData.jobs.forEach(j => {
      if (ids.includes(j.id)) {
        j.status = status;
      }
    });
    logAdminAudit(req.admin.id, 'Bulk Modify Jobs Status', { count: ids.length, status });
  }
  db.writeEmployerDB(employerData);
  res.json({ success: true });
});

app.get('/api/admin/audit', authenticateAdmin, requirePermission('admin'), (req, res) => {
  const data = db.readAdminDB();
  res.json(data.auditLogs || []);
});

app.get('/api/admin/applications', authenticateAdmin, requirePermission('applications'), (req, res) => {
  const employeeData = db.readEmployeeDB();
  const employerData = db.readEmployerDB();
  
  const applications = employeeData.applications || [];
  const users = employeeData.users || [];
  const userMap = Object.fromEntries(users.map(u => [u.id, { email: u.email, name: u.name }]));
  
  const employerApplicants = employerData.applicants || [];
  const empAppMap = {};
  employerApplicants.forEach(a => {
    empAppMap[`${a.employeeId}_${a.jobId}`] = a;
  });

  const enrichedApps = applications.map(app => {
    const userDetail = userMap[app.userId] || {};
    const empApp = empAppMap[`${app.userId}_${app.jobId}`] || {};
    return {
      ...app,
      userEmail: userDetail.email || 'N/A',
      userName: userDetail.name || 'Seeker',
      atsScore: empApp.atsScore !== undefined ? empApp.atsScore : 75,
      matchScore: empApp.matchScore !== undefined ? empApp.matchScore : 70,
      pipelineStatus: empApp.pipelineStatus || app.status || 'applied'
    };
  });

  res.json(enrichedApps);
});

app.put('/api/admin/applications/:id', authenticateAdmin, requirePermission('applications'), (req, res) => {
  const { status, adminNotes } = req.body;
  const data = db.readEmployeeDB();
  const app = (data.applications || []).find(a => a.id === req.params.id);
  if (!app) return res.status(404).json({ error: 'Application not found' });

  if (status) app.status = status;
  if (adminNotes !== undefined) app.adminNotes = adminNotes;

  db.writeEmployeeDB(data);
  logAdminAudit(req.admin.id, 'Update Application', { applicationId: req.params.id, status, hasNotes: adminNotes !== undefined });
  res.json({ success: true, application: app });
});

app.post('/api/admin/profile', authenticateAdmin, (req, res) => {
  const { name, password, currentPassword } = req.body;
  const data = db.readAdminDB();
  const user = data.admins.find(u => u.id === req.admin.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  if (password) {
    if (!currentPassword || !db.verifyPassword(currentPassword, user.passwordHash)) {
      return res.status(403).json({ error: 'Current password is incorrect' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters' });
    }
    user.passwordHash = db.hashPasswordSecure(password);
    data.adminTokens = {};
    const token = db.generateToken();
    data.adminTokens[token] = user.id;
    db.writeAdminDB(data);
    logAdminAudit(req.admin.id, 'Update Profile (Password)', { name: user.name });
    return res.json({ success: true, adminToken: token });
  }

  if (name && typeof name === 'string' && name.trim().length >= 2) {
    user.name = name.trim();
    db.writeAdminDB(data);
    logAdminAudit(req.admin.id, 'Update Profile (Name)', { name: user.name });
  }
  res.json({ success: true });
});

// ── SECURE AI GROQ PROXY ──────────────────────────
app.post('/api/ai/chat', async (req, res) => {
  const { prompt } = req.body;
  try {
    const groqRes = await axios.post(
      'https://api.groq.com/openai/v1/chat/completions',
      { model: 'llama-3.1-8b-instant', messages: [{ role: 'user', content: prompt }] },
      { headers: { 'Authorization': `Bearer ${GROQ_KEY}`, 'Content-Type': 'application/json' } }
    );
    res.json({ content: groqRes.data.choices[0].message.content });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// AI Career Coach
app.post('/api/ai/coach', authenticateEmployee, async (req, res) => {
  const { message } = req.body;
  try {
    const prompt = `You are an AI Career Coach. Respond to candidate: "${message}"`;
    const groqRes = await axios.post(
      'https://api.groq.com/openai/v1/chat/completions',
      { model: 'llama-3.1-8b-instant', messages: [{ role: 'user', content: prompt }] },
      { headers: { 'Authorization': `Bearer ${GROQ_KEY}`, 'Content-Type': 'application/json' } }
    );
    res.json({ reply: groqRes.data.choices[0].message.content });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Resume Review suggestions
app.post('/api/ai/resume-review', authenticateEmployee, async (req, res) => {
  const text = req.user.profile?.resumeText || 'No resume uploaded.';
  try {
    const prompt = `Review this resume content and suggest 5 improvements:\n\n${text}`;
    const groqRes = await axios.post(
      'https://api.groq.com/openai/v1/chat/completions',
      { model: 'llama-3.1-8b-instant', messages: [{ role: 'user', content: prompt }] },
      { headers: { 'Authorization': `Bearer ${GROQ_KEY}`, 'Content-Type': 'application/json' } }
    );
    res.json({ suggestions: groqRes.data.choices[0].message.content });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Cover Letter Generator
app.post('/api/ai/cover-letter', authenticateEmployee, async (req, res) => {
  const { jobTitle, company, jobDesc, resumeText } = req.body;
  const resume = resumeText || req.user.profile?.resumeText || '';

  // Enforce plan limits
  const user = req.user;
  resetDailyLimits(user);
  if (!isPremiumPlan(user.plan)) {
    const adminData = db.readAdminDB();
    const limit = (adminData.settings && adminData.settings.freeCoverLetterLimit) !== undefined ? adminData.settings.freeCoverLetterLimit : 2;
    if (getUsageCount(user, 'coverLettersPerDay') >= limit) {
      return res.status(403).json({ error: `You've used your ${limit} free cover letters for today. Upgrade to Pro for unlimited cover letters.`, upgrade: true });
    }
  } else {
    if (!isWithinLimit(user, 'coverLettersPerDay')) {
      return res.status(403).json({ error: 'You\'ve used your free cover letters for today. Upgrade to Pro for unlimited cover letters.', upgrade: true });
    }
  }

  try {
    const prompt = `Write cover letter for role "${jobTitle}" at "${company}" using resume details:\n${resume}\n\nJD:\n${jobDesc}`;
    const groqRes = await axios.post(
      'https://api.groq.com/openai/v1/chat/completions',
      { model: 'llama-3.1-8b-instant', messages: [{ role: 'user', content: prompt }] },
      { headers: { 'Authorization': `Bearer ${GROQ_KEY}`, 'Content-Type': 'application/json' } }
    );

    // Track usage
    if (!user.usage) user.usage = {};
    user.usage.coverLettersToday = (user.usage.coverLettersToday || 0) + 1;
    const empData = db.readEmployeeDB();
    const dbUser = empData.users.find(u => u.id === user.id);
    if (dbUser) { dbUser.usage = user.usage; db.writeEmployeeDB(empData); }

    res.json({ coverLetter: groqRes.data.choices[0].message.content });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ATS Compatibility Score
app.post('/api/ats/check', authenticateEmployee, async (req, res) => {
  const { resume, jd, role } = req.body;

  // Enforce plan limits
  const user = req.user;
  resetDailyLimits(user);
  if (!isPremiumPlan(user.plan)) {
    const adminData = db.readAdminDB();
    const limit = (adminData.settings && adminData.settings.freeAtsLimit) !== undefined ? adminData.settings.freeAtsLimit : 5;
    if (getUsageCount(user, 'atsChecksPerDay') >= limit) {
      return res.status(403).json({ error: `You've used your ${limit} free ATS checks for today. Upgrade for unlimited checks and full reports.`, upgrade: true });
    }
  } else {
    if (!isWithinLimit(user, 'atsChecksPerDay')) {
      return res.status(403).json({ error: UPGRADE_MESSAGES.atsChecks, upgrade: true });
    }
  }

  try {
    const prompt = `Evaluate ATS compatibility score (out of 100). Return JSON format: {
  "overallScore": 80,
  "grade": "Good",
  "summary": "Resume review summary...",
  "sections": [{"name": "Experience", "score": 85, "feedback": "..."}, {"name": "Skills", "score": 75, "feedback": "..."}, {"name": "Education", "score": 90, "feedback": "..."}],
  "suggestions": [{"type": "critical", "text": "..."}, {"type": "warning", "text": "..."}],
  "missingKeywords": ["node.js", "docker"],
  "strongKeywords": ["javascript", "react"]
}\n\nResume:${resume}\nJD:${jd}\nRole:${role}`;
    const groqRes = await axios.post(
      'https://api.groq.com/openai/v1/chat/completions',
      { model: 'llama-3.1-8b-instant', messages: [{ role: 'user', content: prompt }] },
      { headers: { 'Authorization': `Bearer ${GROQ_KEY}`, 'Content-Type': 'application/json' } }
    );
    const text = groqRes.data.choices[0].message.content;
    const jsonStr = text.match(/\{[\s\S]*\}/)?.[0] || text;

    // Track usage
    if (!user.usage) user.usage = {};
    user.usage.atsChecksToday = (user.usage.atsChecksToday || 0) + 1;
    const empData = db.readEmployeeDB();
    const dbUser = empData.users.find(u => u.id === user.id);
    if (dbUser) { dbUser.usage = user.usage; db.writeEmployeeDB(empData); }

    let resultObj = JSON.parse(jsonStr);
    
    // Inform client if they are on a free plan to show the upgrade call-to-action banner at the bottom
    if (!userHasPremiumAccess(user)) {
      resultObj.gated = true;
      resultObj.message = 'Upgrade to Premium Pro to get custom, in-depth AI match tips, detailed resume editing details, and unlimited job tracking.';
    }

    res.json(resultObj);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Blogs Route ───────────────────────────────────
app.get('/api/blogs', (req, res) => {
  const data = db.readAdminDB();
  res.json(data.blogs || []);
});

app.get('/api/blogs/:id', (req, res) => {
  const data = db.readAdminDB();
  const blog = (data.blogs || []).find(b => b.id === req.params.id);
  if (!blog) return res.status(404).json({ error: 'Article not found' });
  res.json(blog);
});

// ── SUBSCRIPTION / PAYMENTS APIs ──────────────────
app.get('/api/subscription/config', (req, res) => {
  const configured = razorpayService.isConfigured();
  res.json({
    enabled: configured,
    keyId: configured ? razorpayService.getPublicKey() : '',
    message: configured ? 'Razorpay is active.' : 'Online payments are not configured yet. Please contact support.'
  });
});

app.post('/api/subscription/create-order', authenticateEmployee, async (req, res) => {
  const { planId } = req.body;
  if (!planId) return res.status(400).json({ error: 'Plan ID is required' });

  const plan = plans.PLANS[planId];
  if (!plan || planId === 'free') {
    return res.status(400).json({ error: 'Invalid plan selected' });
  }

  try {
    const amountPaise = plan.price * 100;
    const order = await razorpayService.createOrder({
      amountPaise,
      currency: plan.currency || 'INR',
      receipt: 'rcpt_' + Date.now(),
      notes: {
        userId: req.user.id,
        planId: planId
      }
    });

    res.json({
      amount: order.amount,
      currency: order.currency,
      planName: plan.name,
      orderId: order.id
    });
  } catch (err) {
    console.error('Create order failed:', err);
    res.status(500).json({ error: err.message || 'Failed to create order' });
  }
});

app.post('/api/subscription/verify', authenticateEmployee, async (req, res) => {
  const { planId, razorpayPaymentId, razorpayOrderId, razorpaySignature } = req.body;
  if (!planId || !razorpayPaymentId || !razorpayOrderId || !razorpaySignature) {
    return res.status(400).json({ error: 'Missing verification fields' });
  }

  const verified = razorpayService.verifyPaymentSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature);
  if (!verified) {
    return res.status(400).json({ error: 'Payment signature verification failed' });
  }

  const plan = plans.PLANS[planId];
  if (!plan) return res.status(400).json({ error: 'Invalid plan' });

  try {
    const empData = db.readEmployeeDB();
    const user = empData.users.find(u => u.id === req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    user.plan = planId;
    user.subscription = {
      status: 'active',
      planId: planId,
      startDate: new Date().toISOString(),
      endDate: plan.duration ? new Date(Date.now() + plan.duration * 24 * 60 * 60 * 1000).toISOString() : null
    };

    db.writeEmployeeDB(empData);

    // Trigger Seeker & Admin notifications
    triggerNotification(req.user.id, 'Premium Subscription Activated! ⭐', `Thank you for upgrading to JobSync Pro. Your premium benefits are now active.`, 'SUCCESS', 'Premium subscription updates', planId, 'HIGH', 'user');
    triggerNotification('admin1', 'Premium Purchase Received 💰', `User ${req.user.name} (${req.user.email}) purchased plan: ${planId}`, 'SUCCESS', 'Premium purchases', req.user.id, 'HIGH', 'admin');

    res.json({ success: true, plan: planId });
  } catch (err) {
    console.error('Subscription verification failed:', err);
    res.status(500).json({ error: 'Failed to update subscription' });
  }
});

// Employer subscription order and verification routes
app.post('/api/employer/subscription/create-order', authenticateEmployer, async (req, res) => {
  const { planId } = req.body;
  if (!planId) return res.status(400).json({ error: 'Plan ID is required' });

  const plan = plans.EMPLOYER_PLANS[planId];
  if (!plan) {
    return res.status(400).json({ error: 'Invalid plan selected' });
  }

  try {
    const amountPaise = plan.price * 100;
    const order = await razorpayService.createOrder({
      amountPaise,
      currency: plan.currency || 'INR',
      receipt: 'rcpt_emp_' + Date.now(),
      notes: {
        companyId: req.companyId,
        planId: planId
      }
    });

    res.json({
      amount: order.amount,
      currency: order.currency,
      planName: plan.name,
      orderId: order.id
    });
  } catch (err) {
    console.error('Create employer order failed:', err);
    res.status(500).json({ error: err.message || 'Failed to create order' });
  }
});

app.post('/api/employer/subscription/verify', authenticateEmployer, async (req, res) => {
  const { planId, razorpayPaymentId, razorpayOrderId, razorpaySignature } = req.body;
  if (!planId || !razorpayPaymentId || !razorpayOrderId || !razorpaySignature) {
    return res.status(400).json({ error: 'Missing verification fields' });
  }

  const verified = razorpayService.verifyPaymentSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature);
  if (!verified) {
    return res.status(400).json({ error: 'Payment signature verification failed' });
  }

  const plan = plans.EMPLOYER_PLANS[planId];
  if (!plan) return res.status(400).json({ error: 'Invalid plan' });

  try {
    const empData = db.readEmployerDB();
    const employer = empData.employers.find(e => e.id === req.companyId);
    if (!employer) return res.status(404).json({ error: 'Employer not found' });

    employer.plan = planId;
    employer.subscription = {
      status: 'active',
      planId: 'employer_' + planId,
      startDate: new Date().toISOString(),
      endDate: null
    };

    db.writeEmployerDB(empData);

    // Trigger Employer & Admin notifications
    triggerNotification(req.companyId, 'Subscription Upgraded! ⭐', `Your company subscription was successfully updated to ${planId}.`, 'SUCCESS', 'Subscription alerts', planId, 'HIGH', 'employer');
    triggerNotification('admin1', 'Premium Purchase Received 💰', `Employer ${employer.companyName} (${employer.email}) purchased plan: ${planId}`, 'SUCCESS', 'Premium purchases', req.companyId, 'HIGH', 'admin');

    res.json({ success: true, plan: planId });
  } catch (err) {
    console.error('Employer subscription verification failed:', err);
    res.status(500).json({ error: 'Failed to update subscription' });
  }
});


// Notification routes
app.get('/api/notifications', (req, res) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });
  
  // Try Seeker
  const empData = db.readEmployeeDB();
  let userId = empData.tokens[token];
  if (userId) {
    const notifs = (empData.notifications || []).filter(n => n.userId === userId);
    return res.json(notifs.sort((a,b) => new Date(b.created_at) - new Date(a.created_at)));
  }

  // Try Employer
  const employerData = db.readEmployerDB();
  userId = employerData.tokens[token];
  if (userId) {
    const notifs = (employerData.notifications || []).filter(n => n.userId === userId);
    return res.json(notifs.sort((a,b) => new Date(b.created_at) - new Date(a.created_at)));
  }

  // Try Admin
  const adminData = db.readAdminDB();
  const session = adminData.adminTokens[token];
  if (session) {
    userId = typeof session === 'object' ? session.userId : session;
    const notifs = (adminData.notifications || []).filter(n => n.userId === userId);
    return res.json(notifs.sort((a,b) => new Date(b.created_at) - new Date(a.created_at)));
  }

  return res.status(401).json({ error: 'Invalid token' });
});

app.post('/api/notifications/read', (req, res) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });
  const { id } = req.body;

  // Try Seeker
  const empData = db.readEmployeeDB();
  let userId = empData.tokens[token];
  if (userId) {
    empData.notifications = empData.notifications || [];
    empData.notifications.forEach(n => {
      if (n.userId === userId && (id === 'all' || n.id === id)) {
        n.is_read = true;
      }
    });
    db.writeEmployeeDB(empData);
    return res.json({ success: true });
  }

  // Try Employer
  const employerData = db.readEmployerDB();
  userId = employerData.tokens[token];
  if (userId) {
    employerData.notifications = employerData.notifications || [];
    employerData.notifications.forEach(n => {
      if (n.userId === userId && (id === 'all' || n.id === id)) {
        n.is_read = true;
      }
    });
    db.writeEmployerDB(employerData);
    return res.json({ success: true });
  }

  // Try Admin
  const adminData = db.readAdminDB();
  const session = adminData.adminTokens[token];
  if (session) {
    userId = typeof session === 'object' ? session.userId : session;
    adminData.notifications = adminData.notifications || [];
    adminData.notifications.forEach(n => {
      if (n.userId === userId && (id === 'all' || n.id === id)) {
        n.is_read = true;
      }
    });
    db.writeAdminDB(adminData);
    return res.json({ success: true });
  }

  return res.status(401).json({ error: 'Invalid token' });
});

app.delete('/api/notifications/:id', (req, res) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });
  const id = req.params.id;

  // Try Seeker
  const empData = db.readEmployeeDB();
  let userId = empData.tokens[token];
  if (userId) {
    empData.notifications = (empData.notifications || []).filter(n => !(n.userId === userId && n.id === id));
    db.writeEmployeeDB(empData);
    return res.json({ success: true });
  }

  // Try Employer
  const employerData = db.readEmployerDB();
  userId = employerData.tokens[token];
  if (userId) {
    employerData.notifications = (employerData.notifications || []).filter(n => !(n.userId === userId && n.id === id));
    db.writeEmployerDB(employerData);
    return res.json({ success: true });
  }

  // Try Admin
  const adminData = db.readAdminDB();
  const session = adminData.adminTokens[token];
  if (session) {
    userId = typeof session === 'object' ? session.userId : session;
    adminData.notifications = (adminData.notifications || []).filter(n => !(n.userId === userId && n.id === id));
    db.writeAdminDB(adminData);
    return res.json({ success: true });
  }

  return res.status(401).json({ error: 'Invalid token' });
});

app.get('/api/notifications/preferences', (req, res) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });

  // Seekers
  const empData = db.readEmployeeDB();
  let userId = empData.tokens[token];
  if (userId) {
    const prefs = (empData.notification_preferences || []).find(p => p.userId === userId) || {
      userId,
      email_enabled: true,
      push_enabled: true,
      in_app_enabled: true,
      categories: {
        jobMatches: true,
        recruiterMessages: true,
        applicationUpdates: true,
        interviewNotifications: true,
        marketingEmails: true,
        skillTestResults: true,
        aiCoachUpdates: true
      }
    };
    return res.json(prefs);
  }

  // Employers
  const employerData = db.readEmployerDB();
  userId = employerData.tokens[token];
  if (userId) {
    const prefs = (employerData.notification_preferences || []).find(p => p.userId === userId) || {
      userId,
      email_enabled: true,
      push_enabled: true,
      in_app_enabled: true,
      categories: {
        newApplications: true,
        shortlistAlerts: true,
        interviewAccepts: true,
        messages: true,
        postExpiry: true,
        subscriptionAlerts: true
      }
    };
    return res.json(prefs);
  }

  return res.status(401).json({ error: 'Invalid token' });
});

app.put('/api/notifications/preferences', (req, res) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });
  const { email_enabled, push_enabled, in_app_enabled, categories } = req.body;

  // Seekers
  const empData = db.readEmployeeDB();
  let userId = empData.tokens[token];
  if (userId) {
    empData.notification_preferences = empData.notification_preferences || [];
    let idx = empData.notification_preferences.findIndex(p => p.userId === userId);
    const updated = {
      userId,
      email_enabled: email_enabled !== undefined ? email_enabled : true,
      push_enabled: push_enabled !== undefined ? push_enabled : true,
      in_app_enabled: in_app_enabled !== undefined ? in_app_enabled : true,
      categories: categories || {}
    };
    if (idx >= 0) {
      empData.notification_preferences[idx] = updated;
    } else {
      empData.notification_preferences.push(updated);
    }
    db.writeEmployeeDB(empData);
    return res.json(updated);
  }

  // Employers
  const employerData = db.readEmployerDB();
  userId = employerData.tokens[token];
  if (userId) {
    employerData.notification_preferences = employerData.notification_preferences || [];
    let idx = employerData.notification_preferences.findIndex(p => p.userId === userId);
    const updated = {
      userId,
      email_enabled: email_enabled !== undefined ? email_enabled : true,
      push_enabled: push_enabled !== undefined ? push_enabled : true,
      in_app_enabled: in_app_enabled !== undefined ? in_app_enabled : true,
      categories: categories || {}
    };
    if (idx >= 0) {
      employerData.notification_preferences[idx] = updated;
    } else {
      employerData.notification_preferences.push(updated);
    }
    db.writeEmployerDB(employerData);
    return res.json(updated);
  }

  return res.status(401).json({ error: 'Invalid token' });
});

app.get('/api/admin/notifications/stats', authenticateAdmin, (req, res) => {
  const empData = db.readEmployeeDB();
  const employerData = db.readEmployerDB();
  const adminData = db.readAdminDB();

  const allNotifs = [
    ...(empData.notifications || []),
    ...(employerData.notifications || []),
    ...(adminData.notifications || [])
  ];

  const total = allNotifs.length;
  const readCount = allNotifs.filter(n => n.is_read).length;
  const openRate = total > 0 ? Math.round((readCount / total) * 100) : 100;
  const clickRate = total > 0 ? Math.round((readCount * 0.75 / total) * 100) : 0;
  const failed = 0;
  
  res.json({
    totalSent: total,
    deliverySuccessRate: 100,
    openRate,
    clickRate,
    failedNotifications: failed,
    analytics: [
      { category: 'Job Matches', count: allNotifs.filter(n => n.category === 'Job Match').length },
      { category: 'Applications', count: allNotifs.filter(n => n.category === 'Application').length },
      { category: 'Interviews', count: allNotifs.filter(n => n.category === 'Interview').length },
      { category: 'Messages', count: allNotifs.filter(n => n.category === 'Message').length },
      { category: 'System/Admin', count: allNotifs.filter(n => n.category === 'Admin' || n.category === 'System').length }
    ]
  });
});

// ── SEEKER DASHBOARD API ENDPOINTS ──────────────────────────
app.get('/api/seeker/dashboard', authenticateEmployee, (req, res) => {
  const empData = db.readEmployeeDB();
  const employerData = db.readEmployerDB();
  const userId = req.user.id;
  const profile = req.user.profile || {};

  // Applications
  const apps = empData.applications.filter(a => a.userId === userId);
  const totalApplications = apps.length;

  // Shortlisted (check employer side)
  const applicantRecords = employerData.applicants.filter(a => a.employeeId === userId);
  const shortlisted = applicantRecords.filter(a => ['shortlisted', 'interview', 'offer'].includes(a.pipelineStatus)).length;
  const rejected = applicantRecords.filter(a => a.pipelineStatus === 'rejected').length;

  // Interviews
  const interviews = applicantRecords.reduce((acc, a) => acc + (a.interviews?.length || 0), 0);

  // Saved Jobs
  const savedJobs = (empData.savedJobs || []).filter(s => s.userId === userId).length;

  // ATS Score
  const atsScore = profile.lastAtsScore || (req.user.stats?.atsChecks > 0 ? 78 : 0);

  // Profile Completion
  const completion = profile.completionPercentage || calculateProfileCompletion(profile, req.user);

  // Job Match %
  const userSkills = profile.skills || [];
  const allJobs = employerData.jobs.filter(j => j.status === 'active');
  let matchCount = 0;
  allJobs.forEach(j => {
    if (j.skills && j.skills.some(s => userSkills.some(us => us.toLowerCase().includes(s.toLowerCase())))) {
      matchCount++;
    }
  });
  const jobMatch = allJobs.length ? Math.round((matchCount / allJobs.length) * 100) : 0;

  // Profile Views (simulated from applicant view counts)
  const profileViews = applicantRecords.filter(a => a.viewedAt).length || Math.floor(Math.random() * 15) + 3;

  // Recent Activity
  const recentActivity = [];
  apps.slice(-5).reverse().forEach(a => {
    recentActivity.push({ type: 'application', title: `Applied to ${a.jobTitle}`, time: a.appliedAt, icon: '📝' });
  });
  const notifs = (empData.notifications || []).filter(n => n.userId === userId).slice(-3).reverse();
  notifs.forEach(n => {
    recentActivity.push({ type: 'notification', title: n.title, time: n.created_at, icon: '🔔' });
  });

  res.json({
    profileCompletion: completion,
    atsScore,
    totalApplications,
    shortlisted,
    rejected,
    interviews,
    profileViews,
    savedJobs,
    jobMatch,
    recentActivity: recentActivity.slice(0, 8)
  });
});

function calculateProfileCompletion(profile, user) {
  let score = 0;
  if (user.name) score += 15;
  if (user.email) score += 10;
  if (profile.personalDetails?.phone) score += 10;
  if (profile.personalDetails?.location) score += 10;
  if (profile.personalDetails?.summary) score += 15;
  if (profile.skills?.length > 0) score += 15;
  if (profile.experience) score += 10;
  if (profile.education) score += 10;
  if (profile.resumeText) score += 5;
  return Math.min(score, 100);
}

// Saved Jobs
app.get('/api/seeker/saved-jobs', authenticateEmployee, (req, res) => {
  const data = db.readEmployeeDB();
  const employerData = db.readEmployerDB();
  const saved = (data.savedJobs || []).filter(s => s.userId === req.user.id);
  const jobs = saved.map(s => {
    const job = employerData.jobs.find(j => j.id === s.jobId) || s.jobDetails;
    if (!job) return null;
    const company = employerData.employers.find(e => e.id === job.companyId);
    return {
      ...s,
      job: { 
        ...job, 
        companyName: company?.companyName || job.companyName || job.company || 'Unknown', 
        companyLogo: company?.profile?.logo || job.companyLogo 
      }
    };
  }).filter(Boolean);
  res.json(jobs);
});

app.post('/api/seeker/saved-jobs', authenticateEmployee, (req, res) => {
  const { jobId, jobDetails } = req.body;
  const data = db.readEmployeeDB();
  data.savedJobs = data.savedJobs || [];
  const exists = data.savedJobs.find(s => s.userId === req.user.id && s.jobId === jobId);
  if (exists) return res.json({ success: true, message: 'Already saved' });
  data.savedJobs.push({ 
    id: 'sv_' + Date.now(), 
    userId: req.user.id, 
    jobId, 
    savedAt: new Date().toISOString(),
    jobDetails: jobDetails || null
  });
  db.writeEmployeeDB(data);
  res.json({ success: true });
});

app.delete('/api/seeker/saved-jobs/:jobId', authenticateEmployee, (req, res) => {
  const data = db.readEmployeeDB();
  data.savedJobs = (data.savedJobs || []).filter(s => !(s.userId === req.user.id && s.jobId === req.params.jobId));
  db.writeEmployeeDB(data);
  res.json({ success: true });
});

// Interviews (seeker view — reads from employer DB applicant records)
app.get('/api/seeker/interviews', authenticateEmployee, (req, res) => {
  const employerData = db.readEmployerDB();
  const applicantRecords = employerData.applicants.filter(a => a.employeeId === req.user.id);
  const interviews = [];
  applicantRecords.forEach(record => {
    const job = employerData.jobs.find(j => j.id === record.jobId);
    const company = employerData.employers.find(e => e.id === record.companyId);
    (record.interviews || []).forEach((iv, idx) => {
      interviews.push({
        id: `${record.id}_iv_${idx}`,
        applicantId: record.id,
        jobTitle: job?.title || 'Unknown',
        companyName: company?.companyName || 'Unknown',
        companyLogo: company?.profile?.logo,
        date: iv.date,
        type: iv.type || 'Video Call',
        notes: iv.notes,
        meetLink: iv.meetLink || '',
        feedback: iv.feedback || null,
        status: iv.feedback?.decision === 'reject' ? 'completed' : (new Date(iv.date) < new Date() ? 'completed' : 'upcoming')
      });
    });
  });
  interviews.sort((a, b) => new Date(b.date) - new Date(a.date));
  res.json(interviews);
});

// Messages / Conversations (seeker view)
app.get('/api/seeker/conversations', authenticateEmployee, (req, res) => {
  const employerData = db.readEmployerDB();
  const applicantRecords = employerData.applicants.filter(a => a.employeeId === req.user.id);
  const conversations = [];
  applicantRecords.forEach(record => {
    if (record.messages && record.messages.length > 0) {
      const job = employerData.jobs.find(j => j.id === record.jobId);
      const company = employerData.employers.find(e => e.id === record.companyId);
      const lastMsg = record.messages[record.messages.length - 1];
      conversations.push({
        id: record.id,
        jobTitle: job?.title || 'Unknown',
        companyName: company?.companyName || 'Unknown',
        companyLogo: company?.profile?.logo,
        lastMessage: lastMsg.text,
        lastMessageTime: lastMsg.timestamp,
        messageCount: record.messages.length,
        unread: record.messages.filter(m => m.sender === 'recruiter' && !m.readBySeeker).length
      });
    }
  });
  conversations.sort((a, b) => new Date(b.lastMessageTime) - new Date(a.lastMessageTime));
  res.json(conversations);
});

app.get('/api/seeker/conversations/:id/messages', authenticateEmployee, (req, res) => {
  const employerData = db.readEmployerDB();
  const record = employerData.applicants.find(a => a.id === req.params.id && a.employeeId === req.user.id);
  if (!record) return res.status(404).json({ error: 'Conversation not found' });
  // Mark recruiter messages as read
  if (record.messages) {
    record.messages.forEach(m => { if (m.sender === 'recruiter') m.readBySeeker = true; });
    db.writeEmployerDB(employerData);
  }
  const job = employerData.jobs.find(j => j.id === record.jobId);
  const company = employerData.employers.find(e => e.id === record.companyId);
  res.json({
    jobTitle: job?.title,
    companyName: company?.companyName,
    companyLogo: company?.profile?.logo,
    messages: record.messages || []
  });
});

app.post('/api/seeker/conversations/:id/messages', authenticateEmployee, (req, res) => {
  const { text } = req.body;
  const employerData = db.readEmployerDB();
  const record = employerData.applicants.find(a => a.id === req.params.id && a.employeeId === req.user.id);
  if (!record) return res.status(404).json({ error: 'Conversation not found' });
  const msg = { sender: 'candidate', text, timestamp: new Date().toISOString() };
  record.messages = record.messages || [];
  record.messages.push(msg);
  db.writeEmployerDB(employerData);
  // Notify employer
  const job = employerData.jobs.find(j => j.id === record.jobId);
  triggerNotification(record.companyId, 'New Message from Candidate 💬', `${req.user.name} sent a message regarding ${job?.title || 'a position'}: "${text.substring(0, 40)}..."`, 'INFO', 'Candidate message received', record.id, 'MEDIUM', 'employer');
  res.json({ success: true, message: msg });
});

// Skill Assessments
app.get('/api/seeker/assessments', authenticateEmployee, (req, res) => {
  const data = db.readEmployeeDB();
  const assessments = data.assessments || [];
  const results = (data.assessment_results || []).filter(r => r.userId === req.user.id);
  const enriched = assessments.map(a => {
    const result = results.find(r => r.assessmentId === a.id);
    return {
      id: a.id,
      title: a.title,
      category: a.category,
      difficulty: a.difficulty,
      duration: a.duration,
      questionCount: a.questions.length,
      completed: !!result,
      score: result?.score || null,
      completedAt: result?.completedAt || null
    };
  });
  res.json(enriched);
});

app.get('/api/seeker/assessments/:id', authenticateEmployee, (req, res) => {
  const data = db.readEmployeeDB();
  const assessment = (data.assessments || []).find(a => a.id === req.params.id);
  if (!assessment) return res.status(404).json({ error: 'Assessment not found' });
  // Return questions without answers
  const sanitized = {
    ...assessment,
    questions: assessment.questions.map(q => ({ q: q.q, options: q.options }))
  };
  res.json(sanitized);
});

app.post('/api/seeker/assessments/:id/submit', authenticateEmployee, (req, res) => {
  const { answers } = req.body; // array of selected option indexes
  const data = db.readEmployeeDB();
  const assessment = (data.assessments || []).find(a => a.id === req.params.id);
  if (!assessment) return res.status(404).json({ error: 'Assessment not found' });

  // Calculate score
  let correct = 0;
  assessment.questions.forEach((q, i) => {
    if (answers[i] === q.answer) correct++;
  });
  const score = Math.round((correct / assessment.questions.length) * 100);

  // Save result
  data.assessment_results = data.assessment_results || [];
  const existing = data.assessment_results.findIndex(r => r.userId === req.user.id && r.assessmentId === assessment.id);
  const result = {
    id: 'ar_' + Date.now(),
    userId: req.user.id,
    assessmentId: assessment.id,
    score,
    correct,
    total: assessment.questions.length,
    completedAt: new Date().toISOString()
  };
  if (existing >= 0) {
    data.assessment_results[existing] = result;
  } else {
    data.assessment_results.push(result);
  }
  db.writeEmployeeDB(data);

  // Notify
  triggerNotification(req.user.id, `Assessment Complete: ${assessment.title} 🏆`, `You scored ${score}% (${correct}/${assessment.questions.length})`, score >= 70 ? 'SUCCESS' : 'WARNING', 'Skill assessment passed', assessment.id, 'MEDIUM', 'user');

  res.json({ success: true, score, correct, total: assessment.questions.length });
});

// Learning Hub for Seekers
app.get('/api/seeker/learning', authenticateEmployee, (req, res) => {
  const data = db.readEmployeeDB();
  res.json(data.learning_resources || []);
});

// Admin Learning Management
app.get('/api/admin/learning', authenticateAdmin, requirePermission('blogs'), (req, res) => {
  const data = db.readEmployeeDB();
  res.json(data.learning_resources || []);
});

app.post('/api/admin/learning', authenticateAdmin, requirePermission('blogs'), (req, res) => {
  const { title, desc, category, duration, icon, color } = req.body;
  if (!title || !desc) return res.status(400).json({ error: 'Title and description are required' });

  const data = db.readEmployeeDB();
  data.learning_resources = data.learning_resources || [];
  const newItem = {
    id: 'learn_' + Date.now(),
    title,
    desc,
    category: category || 'General',
    duration: duration || '1 hour',
    icon: icon || '📚',
    color: color || 'var(--dash-primary-light)'
  };
  data.learning_resources.push(newItem);
  db.writeEmployeeDB(data);

  logAdminAudit(req.admin.id, 'Create Learning Resource', { itemId: newItem.id, title });
  res.status(201).json(newItem);
});

app.put('/api/admin/learning/:id', authenticateAdmin, requirePermission('blogs'), (req, res) => {
  const { title, desc, category, duration, icon, color } = req.body;
  const data = db.readEmployeeDB();
  data.learning_resources = data.learning_resources || [];
  const idx = data.learning_resources.findIndex(item => item.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Learning resource not found' });

  const updated = {
    ...data.learning_resources[idx],
    title: title || data.learning_resources[idx].title,
    desc: desc || data.learning_resources[idx].desc,
    category: category || data.learning_resources[idx].category,
    duration: duration || data.learning_resources[idx].duration,
    icon: icon || data.learning_resources[idx].icon,
    color: color || data.learning_resources[idx].color
  };
  data.learning_resources[idx] = updated;
  db.writeEmployeeDB(data);

  logAdminAudit(req.admin.id, 'Update Learning Resource', { itemId: req.params.id, title });
  res.json(updated);
});

app.delete('/api/admin/learning/:id', authenticateAdmin, requirePermission('blogs'), (req, res) => {
  const data = db.readEmployeeDB();
  data.learning_resources = data.learning_resources || [];
  const idx = data.learning_resources.findIndex(item => item.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Learning resource not found' });

  const deleted = data.learning_resources.splice(idx, 1)[0];
  db.writeEmployeeDB(data);

  logAdminAudit(req.admin.id, 'Delete Learning Resource', { itemId: req.params.id, title: deleted.title });
  res.json({ success: true });
});

// Admin Assessment Management
app.get('/api/admin/assessments', authenticateAdmin, requirePermission('blogs'), (req, res) => {
  const data = db.readEmployeeDB();
  res.json(data.assessments || []);
});

app.post('/api/admin/assessments', authenticateAdmin, requirePermission('blogs'), (req, res) => {
  const { title, category, difficulty, duration, questions } = req.body;
  if (!title || !questions || !questions.length) {
    return res.status(400).json({ error: 'Title and questions are required' });
  }

  const data = db.readEmployeeDB();
  data.assessments = data.assessments || [];
  const newItem = {
    id: 'assess_' + Date.now(),
    title,
    category: category || 'General',
    difficulty: difficulty || 'Intermediate',
    duration: parseInt(duration) || 20,
    questions: questions.map(q => ({
      q: q.q,
      options: q.options || [],
      answer: parseInt(q.answer) || 0
    }))
  };
  data.assessments.push(newItem);
  db.writeEmployeeDB(data);

  logAdminAudit(req.admin.id, 'Create Assessment', { itemId: newItem.id, title });
  res.status(201).json(newItem);
});

app.put('/api/admin/assessments/:id', authenticateAdmin, requirePermission('blogs'), (req, res) => {
  const { title, category, difficulty, duration, questions } = req.body;
  const data = db.readEmployeeDB();
  data.assessments = data.assessments || [];
  const idx = data.assessments.findIndex(item => item.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Assessment not found' });

  const updated = {
    ...data.assessments[idx],
    title: title || data.assessments[idx].title,
    category: category || data.assessments[idx].category,
    difficulty: difficulty || data.assessments[idx].difficulty,
    duration: duration !== undefined ? parseInt(duration) : data.assessments[idx].duration,
    questions: questions ? questions.map(q => ({
      q: q.q,
      options: q.options || [],
      answer: parseInt(q.answer) || 0
    })) : data.assessments[idx].questions
  };
  data.assessments[idx] = updated;
  db.writeEmployeeDB(data);

  logAdminAudit(req.admin.id, 'Update Assessment', { itemId: req.params.id, title });
  res.json(updated);
});

app.delete('/api/admin/assessments/:id', authenticateAdmin, requirePermission('blogs'), (req, res) => {
  const data = db.readEmployeeDB();
  data.assessments = data.assessments || [];
  const idx = data.assessments.findIndex(item => item.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Assessment not found' });

  const deleted = data.assessments.splice(idx, 1)[0];
  db.writeEmployeeDB(data);

  logAdminAudit(req.admin.id, 'Delete Assessment', { itemId: req.params.id, title: deleted.title });
  res.json({ success: true });
});

// User Settings
app.get('/api/seeker/settings', authenticateEmployee, (req, res) => {
  const data = db.readEmployeeDB();
  const settings = (data.user_settings || []).find(s => s.userId === req.user.id) || {
    darkMode: false,
    emailNotifications: true,
    jobAlerts: true,
    profileVisibility: 'public',
    language: 'en'
  };
  res.json(settings);
});

app.put('/api/seeker/settings', authenticateEmployee, (req, res) => {
  const data = db.readEmployeeDB();
  data.user_settings = data.user_settings || [];
  const idx = data.user_settings.findIndex(s => s.userId === req.user.id);
  const settings = { userId: req.user.id, ...req.body, updatedAt: new Date().toISOString() };
  if (idx >= 0) {
    data.user_settings[idx] = settings;
  } else {
    data.user_settings.push(settings);
  }
  db.writeEmployeeDB(data);
  res.json({ success: true, settings });
});

// Seeker Analytics
app.get('/api/seeker/analytics', authenticateEmployee, (req, res) => {
  const empData = db.readEmployeeDB();
  const employerData = db.readEmployerDB();
  const userId = req.user.id;

  const apps = empData.applications.filter(a => a.userId === userId);
  const applicantRecords = employerData.applicants.filter(a => a.employeeId === userId);

  // Weekly application trend (last 7 days)
  const weeklyTrend = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dayStr = d.toISOString().split('T')[0];
    const count = apps.filter(a => a.appliedAt && a.appliedAt.startsWith(dayStr)).length;
    weeklyTrend.push({ day: d.toLocaleDateString('en-US', { weekday: 'short' }), count });
  }

  // Status breakdown
  const statusBreakdown = {
    applied: applicantRecords.filter(a => a.pipelineStatus === 'applied').length,
    screening: applicantRecords.filter(a => a.pipelineStatus === 'screening').length,
    shortlisted: applicantRecords.filter(a => a.pipelineStatus === 'shortlisted').length,
    interview: applicantRecords.filter(a => a.pipelineStatus === 'interview').length,
    offer: applicantRecords.filter(a => a.pipelineStatus === 'offer').length,
    rejected: applicantRecords.filter(a => a.pipelineStatus === 'rejected').length
  };

  // Response rate
  const responded = applicantRecords.filter(a => a.pipelineStatus !== 'applied').length;
  const responseRate = applicantRecords.length ? Math.round((responded / applicantRecords.length) * 100) : 0;

  // Skills in demand
  const skillDemand = {};
  employerData.jobs.filter(j => j.status === 'active').forEach(j => {
    (j.skills || []).forEach(s => { skillDemand[s] = (skillDemand[s] || 0) + 1; });
  });
  const topSkills = Object.entries(skillDemand).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([skill, count]) => ({ skill, count }));

  // Assessment scores
  const assessResults = (empData.assessment_results || []).filter(r => r.userId === userId);

  res.json({
    weeklyTrend,
    statusBreakdown,
    responseRate,
    topSkills,
    assessmentScores: assessResults.map(r => {
      const assess = (empData.assessments || []).find(a => a.id === r.assessmentId);
      return { title: assess?.title || 'Unknown', score: r.score, date: r.completedAt };
    }),
    totalApplications: apps.length,
    totalViews: applicantRecords.filter(a => a.viewedAt).length || Math.floor(apps.length * 0.6)
  });
});

// Health check
app.get('/health', (req, res) => res.json({ status: `✅ JobSyncAI unified backend running on port ${PORT}` }));

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`✅ JobSyncAI unified server running on port ${PORT}`);
});

module.exports = app;
