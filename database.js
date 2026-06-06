const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function hashPasswordSecure(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash) return false;
  if (storedHash.startsWith('scrypt$')) {
    const [, salt, originalHash] = storedHash.split('$');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(originalHash, 'hex'));
  }
  const legacyHash = crypto.createHash('sha256').update(password).digest('hex');
  return legacyHash === storedHash;
}

const employeeDbPath = path.join(__dirname, 'db_employee.json');
const employerDbPath = path.join(__dirname, 'db_employer.json');
const adminDbPath = path.join(__dirname, 'db_admin.json');

const defaultAdminHash = hashPasswordSecure('password123');
const defaultEmployerHash = hashPasswordSecure('recruiter123');

const defaultEmployeeDb = {
  users: [],
  savedJobs: [],
  applications: [],
  resumes: [],
  tokens: {},
  interviews: [],
  conversations: [],
  messages: [],
  assessments: [
    { id: 'assess_1', title: 'JavaScript Fundamentals', category: 'Frontend', difficulty: 'Intermediate', duration: 30, questions: [
      { q: 'What is closure in JavaScript?', options: ['A function with access to outer scope variables', 'A CSS property', 'A HTML tag', 'A Node.js module'], answer: 0 },
      { q: 'Which method converts JSON to a JS object?', options: ['JSON.stringify()', 'JSON.parse()', 'JSON.convert()', 'JSON.objectify()'], answer: 1 },
      { q: 'What does "===" do in JavaScript?', options: ['Assignment', 'Loose equality', 'Strict equality', 'Not equal'], answer: 2 },
      { q: 'Which is NOT a JavaScript data type?', options: ['undefined', 'boolean', 'float', 'symbol'], answer: 2 },
      { q: 'What is the output of typeof null?', options: ['null', 'undefined', 'object', 'boolean'], answer: 2 }
    ]},
    { id: 'assess_2', title: 'React.js Essentials', category: 'Frontend', difficulty: 'Intermediate', duration: 25, questions: [
      { q: 'What hook manages state in functional components?', options: ['useEffect', 'useState', 'useRef', 'useMemo'], answer: 1 },
      { q: 'What is JSX?', options: ['A JavaScript library', 'A syntax extension for JS', 'A CSS framework', 'A database'], answer: 1 },
      { q: 'Which method is used to update state?', options: ['this.state =', 'setState()', 'updateState()', 'changeState()'], answer: 1 },
      { q: 'What is the virtual DOM?', options: ['A real DOM copy', 'A lightweight JS representation of DOM', 'A browser API', 'A React plugin'], answer: 1 },
      { q: 'What does useEffect replace?', options: ['render()', 'constructor()', 'componentDidMount lifecycle methods', 'setState()'], answer: 2 }
    ]},
    { id: 'assess_3', title: 'Python Programming', category: 'Backend', difficulty: 'Beginner', duration: 20, questions: [
      { q: 'How do you define a function in Python?', options: ['function myFunc()', 'def myFunc():', 'func myFunc()', 'define myFunc()'], answer: 1 },
      { q: 'What is a list comprehension?', options: ['A loop replacement', 'A concise way to create lists', 'A sorting algorithm', 'A data type'], answer: 1 },
      { q: 'Which keyword is used for inheritance?', options: ['extends', 'inherits', 'class Child(Parent):', 'super'], answer: 2 },
      { q: 'What does pip do?', options: ['Runs Python files', 'Installs packages', 'Compiles Python', 'Debugs code'], answer: 1 },
      { q: 'Which is immutable in Python?', options: ['List', 'Dictionary', 'Tuple', 'Set'], answer: 2 }
    ]},
    { id: 'assess_4', title: 'SQL & Databases', category: 'Backend', difficulty: 'Intermediate', duration: 25, questions: [
      { q: 'What does SELECT DISTINCT do?', options: ['Selects all rows', 'Selects unique rows', 'Deletes duplicates', 'Counts rows'], answer: 1 },
      { q: 'Which JOIN returns all rows from both tables?', options: ['INNER JOIN', 'LEFT JOIN', 'FULL OUTER JOIN', 'CROSS JOIN'], answer: 2 },
      { q: 'What is a PRIMARY KEY?', options: ['A foreign reference', 'A unique identifier for rows', 'An index type', 'A constraint'], answer: 1 },
      { q: 'Which clause filters grouped results?', options: ['WHERE', 'HAVING', 'GROUP BY', 'ORDER BY'], answer: 1 },
      { q: 'What is normalization?', options: ['Removing all data', 'Organizing data to reduce redundancy', 'Adding indexes', 'Encrypting data'], answer: 1 }
    ]},
    { id: 'assess_5', title: 'Node.js & Express', category: 'Backend', difficulty: 'Intermediate', duration: 25, questions: [
      { q: 'What is middleware in Express?', options: ['A database', 'Functions that process requests', 'A template engine', 'A router'], answer: 1 },
      { q: 'Which module handles file operations?', options: ['http', 'fs', 'path', 'url'], answer: 1 },
      { q: 'What does npm stand for?', options: ['Node Package Manager', 'New Project Module', 'Node Process Monitor', 'Network Protocol Manager'], answer: 0 },
      { q: 'How do you handle async errors in Express?', options: ['try-catch', 'Error middleware', 'Both A and B', 'console.log'], answer: 2 },
      { q: 'What is the event loop?', options: ['A UI component', 'A mechanism for non-blocking I/O', 'A testing tool', 'A database connector'], answer: 1 }
    ]}
  ],
  assessment_results: [],
  career_coach_chats: [],
  user_settings: [],
  learning_resources: [
    { id: 'learn_1', title: 'Mastering Technical Interviews', desc: 'Learn data structures, algorithms, and system design patterns used in FAANG interviews.', category: 'Interview Prep', duration: '8 hours', icon: '🎯', color: 'var(--dash-primary-light)' },
    { id: 'learn_2', title: 'Resume Writing That Gets Results', desc: 'Craft an ATS-friendly resume that stands out to recruiters and hiring managers.', category: 'Career Skills', duration: '3 hours', icon: '📝', color: 'var(--dash-green-light)' },
    { id: 'learn_3', title: 'Full Stack Web Development 2026', desc: 'Complete guide to React, Node.js, and modern web development practices.', category: 'Technical', duration: '40 hours', icon: '💻', color: 'var(--dash-blue-light)' },
    { id: 'learn_4', title: 'Communication Skills for Tech', desc: 'Improve your soft skills, presentation abilities, and workplace communication.', category: 'Soft Skills', duration: '5 hours', icon: '🗣️', color: 'var(--dash-orange-light)' },
    { id: 'learn_5', title: 'Python for Data Science', desc: 'Master Python, pandas, NumPy, and machine learning fundamentals.', category: 'Technical', duration: '25 hours', icon: '🐍', color: 'rgba(139,92,246,0.1)' },
    { id: 'learn_6', title: 'Salary Negotiation Masterclass', desc: 'Techniques to negotiate better compensation, benefits, and career growth.', category: 'Career Skills', duration: '2 hours', icon: '💰', color: 'rgba(236,72,153,0.1)' }
  ]
};

const defaultEmployerDb = {
  employers: [
    {
      id: 'emp1',
      companyName: 'MetaCorp',
      email: 'recruiter@metacorp.com',
      passwordHash: defaultEmployerHash,
      verified: true,
      verificationBadge: true,
      profile: {
        logo: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=80&q=80',
        description: 'Building the next generation social connection platform.',
        industry: 'Tech / IT',
        website: 'https://metacorp.com',
        socialLinks: { linkedin: 'https://linkedin.com/company/metacorp' },
        size: '10,000+ employees',
        location: 'Bangalore, India'
      },
      plan: 'growth',
      subscription: {
        planId: 'employer_growth',
        status: 'active',
        startDate: new Date().toISOString(),
        endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
      },
      createdAt: new Date().toISOString()
    }
  ],
  team: [
    {
      id: 't1',
      companyId: 'emp1',
      name: 'Sarah HR',
      email: 'sarah@metacorp.com',
      passwordHash: defaultEmployerHash,
      role: 'admin',
      permissions: ['jobs:write', 'jobs:delete', 'applicants:read', 'applicants:write', 'team:manage']
    }
  ],
  jobs: [
    {
      id: 'j1',
      companyId: 'emp1',
      postedBy: 't1',
      title: 'Senior Frontend Developer',
      department: 'Engineering',
      experience: 'Mid (3-5 yrs)',
      skills: ['React', 'JavaScript', 'CSS'],
      salary: '18 - 25 LPA',
      location: 'Bangalore',
      workMode: 'hybrid',
      type: 'Full-Time',
      description: 'We are looking for a Senior Frontend Developer to lead our client interfaces...',
      benefits: 'Health Insurance, Flexible Hours, Learning Budget',
      openings: 3,
      status: 'active',
      viewsCount: 154,
      createdAt: new Date().toISOString()
    }
  ],
  applicants: [],
  tokens: {}
};

const defaultAdminDb = {
  admins: [
    {
      id: 'admin1',
      name: 'Super Admin',
      email: 'admin@jobsync.ai',
      passwordHash: defaultAdminHash
    }
  ],
  tickets: [
    {
      id: 'ticket1',
      userId: 'user1',
      userType: 'employee',
      subject: 'Resume builder issue',
      message: 'I am trying to export my resume but getting blank screen',
      status: 'open',
      replies: [],
      createdAt: new Date().toISOString()
    }
  ],
  blogs: [
    { id: 'b1', title: 'How ATS Actually Works in 2026', desc: 'We break down the truth behind Applicant Tracking Systems and how to beat them.', date: new Date().toISOString(), author: 'JobSyncAI', tags: 'ATS, Resume', image: 'https://images.unsplash.com/photo-1586281380349-632531db7ed4?w=800&q=80' },
    { id: 'b2', title: 'Top 10 AI Tools for Job Seekers', desc: 'Boost your productivity and land interviews faster with these top AI tools.', date: new Date().toISOString(), author: 'JobSyncAI', tags: 'AI, Tips', image: 'https://images.unsplash.com/photo-1485827404727-83b0f562737b?w=800&q=80' }
  ],
  faqs: [
    { id: 'f1', question: 'How do I check my ATS score?', answer: 'Go to ATS Score from navigation, upload your resume, and paste your job description.', category: 'Resume Tools' }
  ],
  coupons: [
    { code: 'WELCOME50', discountPercent: 50, active: true, expiryDate: '2026-12-31' }
  ],
  adminTokens: {},
  auditLogs: []
};

function readEmployeeDB() {
  if (!fs.existsSync(employeeDbPath)) {
    fs.writeFileSync(employeeDbPath, JSON.stringify(defaultEmployeeDb, null, 2));
    return { ...defaultEmployeeDb };
  }
  const data = JSON.parse(fs.readFileSync(employeeDbPath, 'utf8'));
  // Auto-migrate: add missing default collections
  let changed = false;
  for (const key of Object.keys(defaultEmployeeDb)) {
    if (data[key] === undefined) {
      data[key] = JSON.parse(JSON.stringify(defaultEmployeeDb[key]));
      changed = true;
    }
  }
  if (changed) {
    fs.writeFileSync(employeeDbPath, JSON.stringify(data, null, 2));
  }
  return data;
}

function writeEmployeeDB(data) {
  fs.writeFileSync(employeeDbPath, JSON.stringify(data, null, 2));
}

function readEmployerDB() {
  if (!fs.existsSync(employerDbPath)) {
    fs.writeFileSync(employerDbPath, JSON.stringify(defaultEmployerDb, null, 2));
    return { ...defaultEmployerDb };
  }
  return JSON.parse(fs.readFileSync(employerDbPath, 'utf8'));
}

function writeEmployerDB(data) {
  fs.writeFileSync(employerDbPath, JSON.stringify(data, null, 2));
}

function readAdminDB() {
  const defaultSettings = {
    maintenanceMode: false,
    supportEmail: "support@jobsync.ai",
    freeAtsLimit: 5,
    freeCoverLetterLimit: 2,
    freeResumeLimit: 2
  };

  if (!fs.existsSync(adminDbPath)) {
    const initialDb = { ...defaultAdminDb, settings: defaultSettings };
    fs.writeFileSync(adminDbPath, JSON.stringify(initialDb, null, 2));
    return initialDb;
  }
  const data = JSON.parse(fs.readFileSync(adminDbPath, 'utf8'));
  if (!data.settings) {
    data.settings = defaultSettings;
    fs.writeFileSync(adminDbPath, JSON.stringify(data, null, 2));
  }
  return data;
}

function writeAdminDB(data) {
  fs.writeFileSync(adminDbPath, JSON.stringify(data, null, 2));
}

// Backward compatibility fallbacks
function readDB() {
  return readEmployeeDB();
}
function writeDB(data) {
  writeEmployeeDB(data);
}

function hashPassword(pwd) {
  return crypto.createHash('sha256').update(pwd).digest('hex');
}

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

module.exports = {
  readEmployeeDB,
  writeEmployeeDB,
  readEmployerDB,
  writeEmployerDB,
  readAdminDB,
  writeAdminDB,
  readDB,
  writeDB,
  hashPassword,
  hashPasswordSecure,
  verifyPassword,
  generateToken
};