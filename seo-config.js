/**
 * SEO settings per page. Update SITE_URL in .env (production domain).
 * Titles/descriptions here override <title> and meta description on load.
 */
window.JOBSYNC_SEO = {
  siteName: 'JobSyncAI',
  siteUrl: '', // set at runtime from origin, or process.env via server in future
  locale: 'en_IN',
  twitterHandle: '',
  globalKeywords: 'JobSyncAI, job search India, ATS resume, AI resume builder, career tips, cover letter generator',
  pages: {
    'index.html': {
      title: 'JobSyncAI — AI Job Search, ATS Score & Resume Builder',
      description: 'Search jobs with AI match scores, check your ATS resume score, build resumes, and get career tips. Built for job seekers in India.',
      keywords: 'job search India, ATS score checker, AI resume builder, career tips, JobSyncAI',
      index: true
    },
    'search.html': {
      title: 'AI Job Search — Find Matching Jobs | JobSyncAI',
      description: 'Search jobs by role, skills, and location. AI ranks matches and helps you apply faster.',
      keywords: 'job search, AI job matching, developer jobs India, react jobs',
      index: true
    },
    'latest.html': {
      title: 'Latest Curated Jobs | JobSyncAI',
      description: 'Browse admin-curated job listings matched to your skills and interests.',
      keywords: 'latest jobs, curated jobs, hiring India',
      index: true
    },
    'ats.html': {
      title: 'Free ATS Resume Score Checker | JobSyncAI',
      description: 'Upload your resume and get an ATS score, grade, and tips to pass applicant tracking systems.',
      keywords: 'ATS score, resume checker, ATS optimization India',
      index: true
    },
    'resume.html': {
      title: 'AI Resume Builder & Rewriter | JobSyncAI',
      description: 'Rewrite or tailor your resume with AI for any role. Upload PDF or DOCX and generate a professional resume.',
      keywords: 'AI resume builder, resume rewrite, CV generator',
      index: true
    },
    'tips.html': {
      title: 'AI Career Tips & Interview Advice | JobSyncAI',
      description: 'Personalized career coaching: interview prep, salary negotiation, LinkedIn, and fresher guides.',
      keywords: 'career tips, interview preparation, salary negotiation India',
      index: true
    },
    'blog.html': {
      title: 'Career Blog — Job Search & ATS Guides | JobSyncAI',
      description: 'Articles on ATS, resumes, interviews, and AI tools for job seekers.',
      keywords: 'career blog, job search blog, ATS guide',
      index: true
    },
    'article.html': {
      title: 'Article | JobSyncAI Blog',
      description: 'Read career insights and job search guides on JobSyncAI.',
      keywords: 'career article, job search guide',
      index: true
    },
    'pricing.html': {
      title: 'Pricing — Premium Plans | JobSyncAI',
      description: 'Compare free and premium plans: unlimited job search, full ATS reports, resume AI, and more.',
      keywords: 'JobSyncAI pricing, premium job search',
      index: true
    },
    'login.html': {
      title: 'Login | JobSyncAI',
      description: 'Sign in to your JobSyncAI account.',
      keywords: 'JobSyncAI login',
      index: false
    },
    'signup.html': {
      title: 'Sign Up | JobSyncAI',
      description: 'Create a free JobSyncAI account.',
      keywords: 'JobSyncAI sign up',
      index: false
    },
    'profile.html': {
      title: 'My Profile | JobSyncAI',
      description: 'Your JobSyncAI profile, usage stats, and subscription plan.',
      keywords: 'JobSyncAI profile, account settings, subscription',
      index: false
    },

    'cover-letter.html': {
      title: 'AI Cover Letter Generator | JobSyncAI',
      description: 'Generate tailored, ATS-friendly cover letters with AI for any job and company.',
      keywords: 'cover letter generator, AI cover letter, job application letter, cover letter India',
      index: true
    },
    'about.html': {
      title: 'About JobSyncAI — AI Job Search & Career Tools',
      description: 'Learn about JobSyncAI: AI job search, ATS resume scoring, resume builder, and career tools for India.',
      keywords: 'about JobSyncAI, AI job platform India, career tools',
      index: true
    },
    'contact.html': {
      title: 'Contact JobSyncAI — Support & Inquiries',
      description: 'Contact the JobSyncAI team for support, feedback, billing, and partnership inquiries.',
      keywords: 'contact JobSyncAI, JobSyncAI support, help',
      index: true
    },
    'faq.html': {
      title: 'FAQ — JobSyncAI Help & Answers',
      description: 'Answers to common questions about JobSyncAI features, ATS checks, pricing, and accounts.',
      keywords: 'JobSyncAI FAQ, help, ATS FAQ, premium plans',
      index: true
    },
    'privacy-policy.html': {
      title: 'Privacy Policy | JobSyncAI',
      description: 'How JobSyncAI collects, uses, stores, and protects your personal information.',
      keywords: 'JobSyncAI privacy policy, data protection',
      index: true
    },
    'terms-of-service.html': {
      title: 'Terms of Service | JobSyncAI',
      description: 'Terms and conditions for using JobSyncAI job search, ATS, resume, and AI career services.',
      keywords: 'JobSyncAI terms of service, user agreement',
      index: true
    },
    'sitemap.html': {
      title: 'Sitemap | JobSyncAI — All Pages',
      description: 'Browse all JobSyncAI pages: tools, blog, company info, legal, and account links.',
      keywords: 'JobSyncAI sitemap, site map',
      index: true
    },
    'admin.html': {
      title: 'Admin | JobSyncAI',
      description: 'Administration panel.',
      keywords: 'JobSyncAI admin',
      index: false
    },
    'services.html': {
      title: 'Our Services — AI Recruitment & Career Solutions | JobSyncAI',
      description: 'Explore the comprehensive AI-powered career and recruiting solutions offered by JobSyncAI.',
      keywords: 'recruiting solutions, AI career services, resume screening, ATS optimization, JobSyncAI services',
      index: true
    },
    'notifications.html': {
      title: 'Notification Center | JobSyncAI',
      description: 'Stay updated with real-time career events, matches, and notifications on JobSyncAI.',
      keywords: 'career notifications, job matches, notifications',
      index: false
    },
    'share.html': {
      title: 'Professional Profile | JobSyncAI',
      description: 'View this shared professional profile on JobSyncAI.',
      keywords: 'shared resume, candidate profile, job seeker portfolio',
      index: true
    }
  }
};

/** Static meta in HTML source (before seo.js enhances tags). */
(function () {
  const cfg = window.JOBSYNC_SEO;
  if (!cfg || typeof document === 'undefined' || !document.write) return;
  const page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  if (page === 'article.html') return;
  const pageCfg = cfg.pages[page] || cfg.pages['index.html'] || {};
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const seen = new Set();
  const list = [];
  [cfg.globalKeywords, pageCfg.keywords].filter(Boolean).join(',').split(',').forEach(raw => {
    const k = raw.trim();
    const key = k.toLowerCase();
    if (k && !seen.has(key)) {
      seen.add(key);
      list.push(k);
    }
  });
  const kw = esc(list.join(', '));
  const desc = esc((pageCfg.description || '').slice(0, 160));
  if (kw) document.write('<meta name="keywords" content="' + kw + '">');
  if (desc) document.write('<meta name="description" content="' + desc + '">');
})();
