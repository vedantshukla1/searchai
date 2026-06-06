// ── JobSyncAI Plan Configuration ─────────────────
// Defines all plan limits, feature gates, and upgrade messages

const PLANS = {
  free: {
    id: 'free',
    name: 'Free',
    price: 0,
    currency: 'INR',
    duration: null, // unlimited
    limits: {
      searchResults: 10,
      latestJobsLimit: 20,
      atsFullReport: false,
      atsChecksPerDay: 5,
      resumeGenerationsPerDay: 2,
      resumeDownloadsPerDay: 2,
      recommendationsPerDay: 5,
      coverLettersPerDay: 2,
      applicationTracker: true,
      jobMatchScore: true,
      aiResumeOptimization: false,
      prioritySupport: false,
      advancedTips: false,
      premiumBlog: false
    }
  },
  premium_monthly: {
    id: 'premium_monthly',
    name: 'Premium Monthly',
    price: 199,
    currency: 'INR',
    duration: 30, // days
    limits: {
      searchResults: -1, // unlimited
      latestJobsLimit: -1,
      atsFullReport: true,
      atsChecksPerDay: -1,
      resumeGenerationsPerDay: -1,
      resumeDownloadsPerDay: -1,
      recommendationsPerDay: -1,
      coverLettersPerDay: -1,
      applicationTracker: true,
      jobMatchScore: true,
      aiResumeOptimization: true,
      prioritySupport: true,
      advancedTips: true,
      premiumBlog: true
    }
  },
  premium_quarterly: {
    id: 'premium_quarterly',
    name: 'Premium Quarterly',
    price: 499,
    currency: 'INR',
    duration: 90,
    limits: null // same as premium_monthly
  },
  premium_yearly: {
    id: 'premium_yearly',
    name: 'Premium Yearly',
    price: 1499,
    currency: 'INR',
    duration: 365,
    limits: null // same as premium_monthly
  }
};

const EMPLOYER_PLANS = {
  starter: {
    id: 'starter',
    name: 'Starter Plan',
    price: 999,
    currency: 'INR'
  },
  growth: {
    id: 'growth',
    name: 'Growth Plan',
    price: 2999,
    currency: 'INR'
  },
  enterprise: {
    id: 'enterprise',
    name: 'Enterprise Plan',
    price: 9999,
    currency: 'INR'
  }
};

// Quarterly and yearly share premium limits
PLANS.premium_quarterly.limits = { ...PLANS.premium_monthly.limits };
PLANS.premium_yearly.limits = { ...PLANS.premium_monthly.limits };

// ── Upgrade Messages ─────────────────────────────
const UPGRADE_MESSAGES = {
  searchResults: 'Unlock 100+ job opportunities with Premium.',
  latestJobs: 'Upgrade to Premium for unlimited latest job access.',
  atsFullReport: 'Unlock your complete ATS report, keyword analysis, and improvement roadmap.',
  atsChecks: 'You\'ve used your 5 free ATS checks for today. Upgrade for unlimited checks and full reports.',
  resumeGeneration: 'You\'ve used your free resume generation for today. Upgrade for unlimited.',
  resumeDownload: 'You\'ve used your free downloads this month. Upgrade for unlimited.',
  recommendations: 'You\'ve used your daily recommendations. Upgrade for unlimited.',
  coverLetter: 'AI Cover Letter Generator is a Premium feature.',
  applicationTracker: 'Application Tracker is a Premium feature.',
  jobMatchScore: 'Job Match Score is a Premium feature.',
  aiResumeOptimization: 'AI Resume Optimization is a Premium feature.',
  advancedTips: 'Advanced interview prep and salary guides are Premium features.',
  premiumBlog: 'Premium resources and templates require a Premium plan.',
  prioritySupport: 'Priority Support is a Premium feature.'
};

// ── Feature List (for pricing page) ──────────────
const FEATURE_LIST = [
  { name: 'Job Search Results', free: '10 per search', premium: '100+ per search', icon: '🔍' },
  { name: 'Latest Jobs', free: '20 jobs', premium: 'Unlimited', icon: '⭐' },
  { name: 'ATS Score', free: '5 checks/day · score & summary', premium: 'Unlimited · full report', icon: '📊' },
  { name: 'Keyword Analysis', free: '✕', premium: '✓', icon: '🔑' },
  { name: 'Section Breakdown', free: '✕', premium: '✓', icon: '📋' },
  { name: 'Improvement Roadmap', free: '✕', premium: '✓', icon: '🗺️' },
  { name: 'Resume Generation', free: '1/day', premium: 'Unlimited', icon: '✏️' },
  { name: 'Resume Downloads', free: '2/month', premium: 'Unlimited', icon: '📥' },
  { name: 'AI Resume Optimization', free: '✕', premium: '✓', icon: '🤖' },
  { name: 'Job Match Score', free: '✕', premium: '✓', icon: '🎯' },
  { name: 'Cover Letter Generator', free: '✕', premium: '✓', icon: '💌' },
  { name: 'Application Tracker', free: '✕', premium: '✓', icon: '📝' },
  { name: 'Advanced Career Tips', free: '✕', premium: '✓', icon: '💡' },
  { name: 'Premium Blog Resources', free: '✕', premium: '✓', icon: '📰' },
  { name: 'Personalized Recommendations', free: '5/day', premium: 'Unlimited', icon: '⚡' },
  { name: 'Priority Support', free: '✕', premium: '✓', icon: '🛡️' }
];

// ── Helpers ───────────────────────────────────────
function getPlanLimits(planName) {
  if (planName === 'premium' || planName?.startsWith('premium_')) {
    return PLANS.premium_monthly.limits;
  }
  return PLANS.free.limits;
}

function isPremiumPlan(planName) {
  return planName === 'premium' || (planName && planName.startsWith('premium_'));
}

function canAccessFeature(user, feature) {
  const limits = getPlanLimits(user.plan);
  return limits[feature] === true || limits[feature] === -1;
}

function getUsageCount(user, feature) {
  if (!user.usage) return 0;
  const map = {
    resumeGenerationsPerDay: 'resumeGenerationsToday',
    resumeDownloadsPerDay: 'resumeDownloadsToday',
    recommendationsPerDay: 'recommendationsToday',
    atsChecksPerDay: 'atsChecksToday',
    coverLettersPerDay: 'coverLettersToday'
  };
  return user.usage[map[feature]] || 0;
}

function isWithinLimit(user, feature) {
  const limits = getPlanLimits(user.plan);
  const limit = limits[feature];
  if (limit === -1) return true; // unlimited
  if (limit === true || limit === false) return limit;
  return getUsageCount(user, feature) < limit;
}

// Reset daily counters if it's a new day
function resetDailyLimits(user) {
  const today = new Date().toISOString().split('T')[0];
  if (!user.usage) user.usage = {};
  if (user.usage.lastResumeGenDate !== today) {
    user.usage.resumeGenerationsToday = 0;
    user.usage.lastResumeGenDate = today;
  }
  if (user.usage.lastRecommendationDate !== today) {
    user.usage.recommendationsToday = 0;
    user.usage.lastRecommendationDate = today;
  }
  if (user.usage.lastAtsCheckDate !== today) {
    user.usage.atsChecksToday = 0;
    user.usage.lastAtsCheckDate = today;
  }
  if (user.usage.lastDownloadDate !== today) {
    user.usage.resumeDownloadsToday = 0;
    user.usage.lastDownloadDate = today;
  }
  if (user.usage.lastCoverLetterDate !== today) {
    user.usage.coverLettersToday = 0;
    user.usage.lastCoverLetterDate = today;
  }
}

// Reset monthly counters if it's a new month
function resetMonthlyLimits(user) {
  const thisMonth = new Date().toISOString().slice(0, 7); // YYYY-MM
  if (!user.usage) user.usage = {};
  if (user.usage.lastDownloadResetDate !== thisMonth) {
    user.usage.resumeDownloadsThisMonth = 0;
    user.usage.lastDownloadResetDate = thisMonth;
  }
}

// Check if subscription has expired
function isSubscriptionActive(user) {
  if (!user.subscription || user.subscription.status !== 'active') return false;
  if (!user.subscription.endDate) return false;
  return new Date(user.subscription.endDate) > new Date();
}

/** True when user should get Premium features (search, tracker, save job, etc.) */
function userHasPremiumAccess(user) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (!isPremiumPlan(user.plan)) return false;
  if (!user.subscription) return true;
  if (user.subscription.status === 'inactive' || user.subscription.status === 'expired') {
    return false;
  }
  if (!user.subscription.endDate) return true;
  return isSubscriptionActive(user);
}

module.exports = {
  PLANS,
  EMPLOYER_PLANS,
  UPGRADE_MESSAGES,
  FEATURE_LIST,
  getPlanLimits,
  isPremiumPlan,
  canAccessFeature,
  getUsageCount,
  isWithinLimit,
  resetDailyLimits,
  resetMonthlyLimits,
  isSubscriptionActive,
  userHasPremiumAccess
};
