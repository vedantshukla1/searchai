// Theme Manager & Initialization
function initTheme() {
  document.body.classList.remove('dark-mode');
}

function injectThemeToggleButtons() {
  // Disabled as per user request to remove dark mode logic
}

function toggleGlobalDarkMode() {
  // Disabled as per user request to remove dark mode logic
}

function updateThemeToggleButtons() {
  // Disabled as per user request to remove dark mode logic
}

// Auto init theme on document load
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initTheme);
} else {
  initTheme();
}

// AI calls are proxied through /api/ai/chat — no client-side API keys
const ms = document.createElement('script'); ms.src = 'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js'; document.head.appendChild(ms);
const ps = document.createElement('script'); ps.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'; document.head.appendChild(ps);

function openDashSidebar() {
  const s = document.getElementById('dashSidebar');
  const o = document.getElementById('mobileOverlay');
  if (s) s.classList.add('open');
  if (o) o.classList.add('active');
}
function closeDashSidebar() {
  const s = document.getElementById('dashSidebar');
  const o = document.getElementById('mobileOverlay');
  if (s) s.classList.remove('open');
  if (o) o.classList.remove('active');
}
function openSidebar() {
  if (document.body.classList.contains('dashboard-page')) {
    const s = document.getElementById('dashSidebar');
    if (s && s.classList.contains('open')) {
      closeDashSidebar();
    } else {
      openDashSidebar();
    }
  } else {
    const d = document.getElementById('mobileDrawer');
    if (d) {
      d.classList.toggle('open');
    } else {
      openDashSidebar();
    }
  }
}
function closeSidebar() {
  if (document.body.classList.contains('dashboard-page')) {
    closeDashSidebar();
  } else {
    const d = document.getElementById('mobileDrawer');
    if (d) {
      d.classList.remove('open');
    } else {
      closeDashSidebar();
    }
  }
}
function toggleFilters() {
  const p = document.getElementById('filter-panel');
  const a = document.getElementById('filter-arrow');
  if (p && a) {
    const open = p.classList.toggle('open');
    a.classList.toggle('open', open);
    a.textContent = open ? '▲' : '▼';
  }
}



document.querySelectorAll('.chips').forEach(g => {
  g.querySelectorAll('.chip').forEach(c => c.addEventListener('click', () => {
    g.querySelectorAll('.chip').forEach(x => x.classList.remove('on')); c.classList.add('on');
  }));
});

function updSal() {
  let mn = +document.getElementById('sal-min').value, mx = +document.getElementById('sal-max').value;
  if (mn > mx) { const t = mn; mn = mx; mx = t; }
  document.getElementById('sal-val').textContent = `₹${mn} – ₹${mx} LPA`;
}

async function handleUpload(iid, nid, tid) {
  const file = document.getElementById(iid).files[0]; if (!file) return;
  const el = document.getElementById(nid); el.style.display = 'block'; el.style.color = '#888'; el.textContent = `Reading ${file.name}...`;
  try {
    let text = ''; const ext = file.name.split('.').pop().toLowerCase();
    localStorage.setItem('last_uploaded_resume_ext', ext);
    localStorage.setItem('last_uploaded_resume_name', file.name);
    if (ext === 'docx') { const ab = await file.arrayBuffer(); const r = await mammoth.extractRawText({ arrayBuffer: ab }); text = r.value; }
    else if (ext === 'pdf') {
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      const ab = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: ab }).promise;
      const pages = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const pg = await pdf.getPage(i);
        const c = await pg.getTextContent();
        
        // Group items by vertical position (y coordinate)
        const lineGroups = {};
        for (const item of c.items) {
          if (!item.str.trim()) continue;
          // Use transform[5] as the y coordinate. Round to handle slight offsets.
          const y = Math.round(item.transform[5] * 2) / 2;
          if (!lineGroups[y]) {
            lineGroups[y] = [];
          }
          lineGroups[y].push(item);
        }
        
        // Sort keys (y-coordinates) descending (top of page has highest y coordinate in PDF)
        const sortedY = Object.keys(lineGroups).map(Number).sort((a, b) => b - a);
        
        const pageLines = [];
        for (const y of sortedY) {
          // Sort items on the same line by x-coordinate (transform[4])
          const items = lineGroups[y].sort((a, b) => a.transform[4] - b.transform[4]);
          
          let lineText = '';
          let lastX = null;
          for (const item of items) {
            if (lastX !== null) {
              const diff = item.transform[4] - lastX;
              if (diff > 12) {
                lineText += '   ';
              } else if (diff > 5) {
                lineText += ' ';
              }
            }
            lineText += item.str;
            lastX = item.transform[4] + (item.width || 0);
          }
          pageLines.push(lineText);
        }
        pages.push(pageLines.join('\n'));
      }
      text = pages.join('\n\n');
    } else if (ext === 'doc') { el.style.color = '#fbbf24'; el.textContent = '⚠ Save as .docx or .txt'; return; }
    else { text = await file.text(); }
    if (!text.trim()) throw new Error('No text found.');
    document.getElementById(tid).value = text;
    el.style.color = '#4ade80'; el.textContent = `✓ ${file.name} (${text.split(/\s+/).length} words)`;
  } catch (e) { el.style.color = '#f87171'; el.textContent = `✕ ${e.message}`; }
}

['ats-zone', 'res-zone', 's-zone'].forEach(zid => {
  const z = document.getElementById(zid); if (!z) return;
  z.addEventListener('dragover', e => { e.preventDefault(); z.classList.add('drag'); });
  z.addEventListener('dragleave', () => z.classList.remove('drag'));
  z.addEventListener('drop', e => {
    e.preventDefault(); z.classList.remove('drag');
    const f = e.dataTransfer.files[0]; if (!f) return;
    const iid = z.querySelector('input').id, nid = z.querySelector('.upload-name').id, tid = zid === 'ats-zone' ? 'ats-text' : zid === 's-zone' ? 's-resume-text' : 'res-text';
    const dt = new DataTransfer(); dt.items.add(f); document.getElementById(iid).files = dt.files;
    handleUpload(iid, nid, tid);
  });
});

async function groq(prompt, maxTok = 3000) {
  const r = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, maxTok })
  });
  if (!r.ok) { const e = await r.json(); throw new Error(e.error || `HTTP ${r.status}`); }
  return (await r.json()).content;
}
const busy = (id, on, t) => { const b = document.getElementById(id + '-btn'), s = document.getElementById(id + '-btntxt'); if (b) b.disabled = on; if (s) s.textContent = t; };
const load = (id, on) => document.getElementById(id + '-load').classList.toggle('on', on);
const setErr = (id, m) => { const e = document.getElementById(id + '-err'); e.textContent = m; e.classList.toggle('on', !!m); };

window.userPlan = 'free';
window.selectedPlanId = 'premium_quarterly';

// Dynamically inject Upgrade Modal and Nav improvements
document.addEventListener('DOMContentLoaded', () => {
  if (!document.getElementById('upgrade-modal-overlay')) {
    const modalDiv = document.createElement('div');
    modalDiv.id = 'upgrade-modal-overlay';
    modalDiv.className = 'modal-overlay';
    modalDiv.innerHTML = `
      <div class="upgrade-modal">
        <button class="modal-close" onclick="hideUpgradeModal()">✕</button>
        <div class="upgrade-title">⭐ Upgrade to Premium</div>
        <div class="upgrade-subtitle" id="upgrade-msg">Unlock the full power of JobSyncAI</div>
        
        <div class="plans-grid">
          <div class="plan-mini-card" onclick="selectPlan('premium_monthly')" id="plan-monthly">
            <div class="plan-mini-name">Monthly</div>
            <div class="plan-mini-price">₹199</div>
            <div class="plan-mini-dur">/ month</div>
          </div>
          <div class="plan-mini-card active" onclick="selectPlan('premium_quarterly')" id="plan-quarterly">
            <div class="plan-badge-pop">POPULAR</div>
            <div class="plan-mini-name">Quarterly</div>
            <div class="plan-mini-price">₹499</div>
            <div class="plan-mini-dur">/ 3 months</div>
          </div>
          <div class="plan-mini-card" onclick="selectPlan('premium_yearly')" id="plan-yearly">
            <div class="plan-badge-pop" style="background:#10b981;color:#fff;">BEST VALUE</div>
            <div class="plan-mini-name">Yearly</div>
            <div class="plan-mini-price">₹1499</div>
            <div class="plan-mini-dur">/ year</div>
          </div>
        </div>
        
        <div class="upgrade-features">
          <div class="uf-item"><span class="uf-icon">✓</span> 100+ job search results</div>
          <div class="uf-item"><span class="uf-icon">✓</span> Full ATS score report</div>
          <div class="uf-item"><span class="uf-icon">✓</span> Unlimited resume builds</div>
          <div class="uf-item"><span class="uf-icon">✓</span> AI cover letter generator</div>
          <div class="uf-item"><span class="uf-icon">✓</span> Application tracker board</div>
          <div class="uf-item"><span class="uf-icon">✓</span> Priority support</div>
        </div>
        
        <button class="btn" style="background:linear-gradient(135deg, #fbbf24 0%, #d97706 100%);color:#000;border:none;border-radius:10px;font-weight:700;" onclick="upgradePlan()">Upgrade Now →</button>
        <div style="font-size:0.68rem;color:var(--g3);margin-top:1rem;">🔒 Secure payment processed via Razorpay</div>
      </div>
    `;
    document.body.appendChild(modalDiv);
  }

    // Dynamic navbar injection to update all pages to the new premium header
    const dnav = document.querySelector('.dnav');
    if (dnav) {
      const pageName = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
      
      const header = document.createElement('header');
      header.className = 'header-nav';
      header.id = 'headerNav';
      
      header.innerHTML = `
        <div class="nav-container">
          <a class="logo" href="index.html">JobSync<em>AI</em></a>
          <nav class="nav-links">
            <a class="nav-link ${pageName === 'index.html' ? 'active' : ''}" href="index.html">Home</a>
            <a class="nav-link ${pageName === 'search.html' ? 'active' : ''}" href="search.html">Search Jobs</a>
            <a class="nav-link ${pageName === 'latest.html' ? 'active' : ''}" href="latest.html">Latest Jobs</a>
            <a class="nav-link ${pageName === 'ats.html' ? 'active' : ''}" href="ats.html">ATS Score</a>
            <a class="nav-link ${pageName === 'resume.html' ? 'active' : ''}" href="resume.html">Resume AI</a>
            <a class="nav-link ${pageName === 'tips.html' ? 'active' : ''}" href="tips.html">Career Tips</a>
          </nav>
          <div class="nav-actions">
            <a class="btn btn-outline auth-guest" href="login.html" id="navLoginBtn">Login</a>
            <a class="btn btn-primary auth-guest" href="signup.html" id="navSignupBtn">Sign Up</a>
            <a class="btn btn-outline auth-user" href="profile.html" style="display:none;" id="navProfileBtn">Dashboard</a>
            <a class="btn btn-primary auth-admin" href="admin/dashboard.html" style="display:none;" id="navAdminBtn">Admin Panel</a>
          </div>
          <button class="mobile-menu-btn" onclick="openSidebar()">☰</button>
        </div>
      `;
      
      const drawer = document.createElement('div');
      drawer.id = 'mobileDrawer';
      drawer.className = 'mobile-drawer';
      drawer.innerHTML = `
        <div class="mobile-drawer-header">
          <a class="logo" href="index.html">JobSync<em>AI</em></a>
          <button class="mobile-menu-btn" onclick="closeSidebar()">✕</button>
        </div>
        <a class="nav-link ${pageName === 'index.html' ? 'active' : ''}" href="index.html">Home</a>
        <a class="nav-link ${pageName === 'search.html' ? 'active' : ''}" href="search.html">Search Jobs</a>
        <a class="nav-link ${pageName === 'latest.html' ? 'active' : ''}" href="latest.html">Latest Jobs</a>
        <a class="nav-link ${pageName === 'ats.html' ? 'active' : ''}" href="ats.html">ATS Score</a>
        <a class="nav-link ${pageName === 'resume.html' ? 'active' : ''}" href="resume.html">Resume AI</a>
        <a class="nav-link ${pageName === 'tips.html' ? 'active' : ''}" href="tips.html">Career Tips</a>
      `;
      
      dnav.parentNode.insertBefore(header, dnav);
      dnav.remove();
      
      const mnav = document.querySelector('.mnav');
      if (mnav) mnav.remove();
      
      const sidebar = document.querySelector('.sidebar');
      if (sidebar) sidebar.remove();
      
      const overlay = document.querySelector('.overlay');
      if (overlay) overlay.remove();
      
      document.body.appendChild(drawer);

      // Re-run checkAuth to toggle auth-guest / auth-user visibility in the newly injected navbar
      if (typeof checkAuth === 'function') {
        checkAuth();
      }
    }

    updateGoProNav(false);
  });

/** Show "Go Pro" in nav for guests/free; hide for Premium accounts */
function updateGoProNav(isPremium) {
  const configs = [
    { nav: '.dnav-center' },
    { nav: '.sb-links' }
  ];
  configs.forEach(({ nav }) => {
    const container = document.querySelector(nav);
    if (!container) return;
    const link = container.querySelector('.nav-go-pro');
    if (link) link.remove();
  });
}

function showUpgradeModal(feature, message) {
  const msgMap = {
    searchResults: 'Unlock 100+ job opportunities with Premium.',
    latestJobs: 'Upgrade to Premium for unlimited latest job access.',
    atsFullReport: 'Unlock your complete ATS report, keyword analysis, and improvement roadmap.',
    atsChecks: 'You\'ve used your 5 free ATS checks for today. Upgrade for unlimited checks and full reports.',
    resumeGeneration: 'Upgrade to Premium for unlimited daily resume generations.',
    resumeDownload: 'Upgrade to Premium for unlimited monthly resume downloads.',
    recommendations: 'Upgrade to Premium for unlimited career coaching tips.',
    coverLetter: 'AI Cover Letter Generator is a Premium feature.',
    applicationTracker: 'Application Tracker is a Premium feature.',
    jobMatchScore: 'Job Match Score is a Premium feature.'
  };
  document.getElementById('upgrade-msg').textContent = message || msgMap[feature] || 'Unlock the full power of JobSyncAI';
  document.getElementById('upgrade-modal-overlay').classList.add('on');
}

function hideUpgradeModal() {
  document.getElementById('upgrade-modal-overlay').classList.remove('on');
}

function selectPlan(planId) {
  window.selectedPlanId = planId;
  document.querySelectorAll('.plan-mini-card').forEach(c => c.classList.remove('active'));
  if (planId === 'premium_monthly') document.getElementById('plan-monthly').classList.add('active');
  if (planId === 'premium_quarterly') document.getElementById('plan-quarterly').classList.add('active');
  if (planId === 'premium_yearly') document.getElementById('plan-yearly').classList.add('active');
}

function loadPaymentsScript() {
  return new Promise((resolve, reject) => {
    if (typeof window.startRazorpayCheckout === 'function') {
      resolve();
      return;
    }
    const existing = document.querySelector('script[src="payments.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Failed to load payments.js')));
      return;
    }
    const s = document.createElement('script');
    s.src = 'payments.js';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Failed to load payments.js'));
    document.body.appendChild(s);
  });
}

async function upgradePlan() {
  const planId = window.selectedPlanId || 'premium_quarterly';
  try {
    await loadPaymentsScript();
    await window.startRazorpayCheckout(planId);
  } catch (e) {
    alert(e.message || 'Could not start checkout');
  }
}

async function doSearch() {
  const title = document.getElementById('s-title').value.trim();
  const loc = document.getElementById('s-loc').value.trim();
  if (!title || !loc) { alert('Enter job title and location.'); return; }

  if (getToken()) {
    await checkAuth();
  } else {
    window.userPlan = 'free';
  }

  saveUserInterestsFromSearch();

  const resumeText = document.getElementById('s-resume-text')?.value?.trim() || '';
  busy('s', true, 'Searching...'); load('s', true); setErr('s', '');
  document.getElementById('s-results').innerHTML = '';

  try {
    const res = await fetchAPI('/api/jobs', {
      method: 'POST',
      body: JSON.stringify({
        title,
        location: loc,
        exp: document.getElementById('s-exp').value,
        type: document.getElementById('s-type').value,
        industry: document.getElementById('s-ind').value,
        posted: document.getElementById('s-posted').value,
        skills: document.getElementById('s-skills').value.trim(),
        resumeText
      })
    });

    if (!res.ok) throw new Error(`Server error: ${res.status}`);
    const data = await res.json();
    const jobs = data.jobs || [];
    window._lastSearchJobs = jobs;
    window._searchIsPremium = data.isPremium === true;
    const totalCount = data.totalCount ?? jobs.length;
    const localCount = data.localCount ?? 0;
    const externalCount = data.externalCount ?? 0;
    const jsearchStatus = data.jsearchStatus || (data.jsearchConnected === false ? 'no_key' : 'unknown');

    if (!jobs.length) {
      let emptyMsg = 'No jobs found. Try different filters.';
      if (jsearchStatus === 'quota_exceeded') {
        emptyMsg = 'JSearch API monthly quota is used up — no external jobs available right now. Only JobSync employer listings can appear until the quota resets or you upgrade your RapidAPI JSearch plan.';
      } else if (jsearchStatus === 'no_key') {
        emptyMsg = 'JSearch API key is not configured. Add JSEARCH_KEY to your .env file to load external jobs from Indeed, LinkedIn, Glassdoor, and more.';
      } else if (jsearchStatus === 'invalid_key') {
        emptyMsg = 'JSearch API key is invalid. Check JSEARCH_KEY in your .env file.';
      }
      document.getElementById('s-results').innerHTML = `<p style="color:#555;padding:2rem 0">${emptyMsg}</p>`;
      return;
    }

    const jsearchBanner = (() => {
      if (jsearchStatus === 'ok') {
        const sources = [];
        if (localCount) sources.push(`${localCount} JobSync`);
        if (externalCount) sources.push(`${externalCount} JSearch`);
        return sources.length
          ? `<div style="margin-bottom:1rem;padding:.75rem 1rem;background:rgba(16,185,129,.08);border:1px solid rgba(16,185,129,.25);border-radius:10px;color:#6ee7b7;font-size:.85rem;">✅ JSearch connected — ${sources.join(' · ')} jobs (Indeed, LinkedIn, Glassdoor, Naukri, etc.)</div>`
          : '';
      }
      if (jsearchStatus === 'quota_exceeded') {
        return `<div style="margin-bottom:1rem;padding:.75rem 1rem;background:rgba(251,191,36,.1);border:1px solid rgba(251,191,36,.3);border-radius:10px;color:#fbbf24;font-size:.85rem;">⚠️ JSearch quota exceeded — showing ${localCount} JobSync job(s) only. Upgrade RapidAPI plan or wait for monthly reset.</div>`;
      }
      if (jsearchStatus === 'no_key') {
        return `<div style="margin-bottom:1rem;padding:.75rem 1rem;background:rgba(251,191,36,.1);border:1px solid rgba(251,191,36,.3);border-radius:10px;color:#fbbf24;font-size:.85rem;">⚠️ JSearch not configured — showing JobSync employer jobs only.</div>`;
      }
      if (jsearchStatus === 'error' || jsearchStatus === 'forbidden') {
        return `<div style="margin-bottom:1rem;padding:.75rem 1rem;background:rgba(251,191,36,.1);border:1px solid rgba(251,191,36,.3);border-radius:10px;color:#fbbf24;font-size:.85rem;">⚠️ JSearch unavailable — showing JobSync employer jobs only.</div>`;
      }
      return '';
    })();

    const isLoggedIn = !!getToken();
    const premiumBadge = window._searchIsPremium
      ? `<div style="margin-bottom:1rem;padding:.75rem 1rem;background:rgba(251,191,36,.1);border:1px solid rgba(251,191,36,.3);border-radius:10px;color:#fbbf24;font-size:.85rem;font-weight:600;">⭐ Premium active — full results & Save Job enabled</div>`
      : (isLoggedIn
        ? `<div style="margin-bottom:1rem;padding:.75rem 1rem;background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.3);border-radius:10px;color:#f87171;font-size:.85rem;font-weight:600;">⚠️ Free plan — showing ${jobs.length} of ${totalCount} results with full details. <button type="button" style="background:none;border:none;color:#fbbf24;text-decoration:underline;font-weight:600;cursor:pointer;font-size:.85rem;padding:0;" onclick="showUpgradeModal('searchResults')">Upgrade to Premium</button> for all results and Save Job.</div>`
        : `<div style="margin-bottom:1rem;padding:.75rem 1rem;background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.3);border-radius:10px;color:#f87171;font-size:.85rem;font-weight:600;">⚠️ Showing ${jobs.length} of ${totalCount} results (Guest). <a href="login.html?next=search.html" style="color:#fbbf24;text-decoration:underline;">Log in</a> or upgrade to Premium for all matches.</div>`);

    const resultLabel = window._searchIsPremium
      ? `${jobs.length} live results for "${title}" in ${loc}`
      : `${jobs.length} of ${totalCount} results for "${title}" in ${loc}`;

    let html = jsearchBanner + premiumBadge + `<div class="result-hdr">
        <div class="result-hdr-title">${resultLabel}</div>
        <div class="result-hdr-meta">${new Date().toLocaleTimeString()}${window._searchIsPremium ? ' · Pro' : ''}</div>
       </div>`
      + jobs.map((j, i) => jcard(j, i)).join('');

    const hasMoreLocked = !window._searchIsPremium && totalCount > jobs.length;
    if (hasMoreLocked) {
      html += `
      <div class="upgrade-banner">
        <h3>⭐ Unlock ${totalCount - jobs.length} More Job Opportunities</h3>
        <p>You are seeing ${jobs.length} full results on the Free plan. Upgrade to Premium to unlock all ${totalCount} matches and Save Job.</p>
        <button class="btn" style="width:auto;margin:0 auto" onclick="showUpgradeModal('searchResults')">Upgrade to Premium</button>
      </div>`;
    }
    document.getElementById('s-results').innerHTML = html;

  } catch (e) {
    setErr('s', e.message.includes('Failed to fetch')
      ? '❌ Backend not running. Start server with: node server.js'
      : '❌ ' + e.message);
  }
  finally { busy('s', false, 'Find Jobs →'); load('s', false); }
}

function jcard(j, i) {
  if (j.blurred) {
    return `<div class="job-card blurred" style="animation-delay:${i * 50}ms">
      <div class="job-card-paywall-overlay">
        <div class="jpo-lock">🔒</div>
        <div class="jpo-text">Unlock 100+ job opportunities with Premium</div>
        <button class="jpo-btn" onclick="showUpgradeModal('searchResults')">Upgrade Now →</button>
      </div>
      <div class="jc-head">
        <div class="jc-left">
          <div class="jc-co"><div class="jc-av">CO</div><span class="jc-coname">░░░░░░ ░░░</span></div>
          <div class="jc-title">░░░░░░░ ░░░░░░░░░</div>
          <div class="jc-tags">
            <span class="jc-tag">📍 ░░░░░░░░</span>
          </div>
        </div>
      </div>
    </div>`;
  }

  const m = j.matchScore || 70, sc = m >= 75 ? 'hi' : m >= 60 ? 'md' : 'lo';
  const jobSource = j.jobSource || (j.postedBy === 'admin' ? 'admin' : 'recruiter');
  const applyLink = j.applyLink || j.job_apply_link || j.applyUrl || '';
  const hasApplyUrl = applyLink && applyLink !== '#' && applyLink.trim() !== '';
  const isLocal = j.source === 'local';
  const isAdminDirect = jobSource === 'admin' && hasApplyUrl;

  let formattedApplyLink = applyLink;
  if (formattedApplyLink && formattedApplyLink !== '#' && !/^https?:\/\//i.test(formattedApplyLink.trim())) {
    formattedApplyLink = 'https://' + formattedApplyLink.trim();
  }

  // Admin = direct external apply | Recruiter local = in-app apply page | External = outbound link
  const applyBtn = isAdminDirect
    ? `<a href="${formattedApplyLink}" target="_blank" rel="noopener noreferrer" class="jc-btn pri">Apply Now →</a>`
    : (isLocal
      ? `<a href="job.html?id=${j.id}" class="jc-btn pri">Apply Now →</a>`
      : (formattedApplyLink ? `<a href="${formattedApplyLink}" target="_blank" rel="noopener noreferrer" class="jc-btn pri">Apply Now →</a>` : ''));

  const saveBtn = isAdminDirect
    ? ''
    : (window._searchIsPremium ? `<button type="button" class="jc-btn" onclick="saveJobToTracker(${i})">💾 Save Job</button>` : `<button type="button" class="jc-btn" onclick="showUpgradeModal('applicationTracker')">💾 Save (Pro)</button>`);

  const scoreBlock = `<div class="jc-right"><div class="jc-score ${sc}">${m}%</div></div>`;

  const whyBlock = `<strong>Why:</strong> ${j.whyMatch || ''}
       ${(j.topSkills || []).length ? `<div class="jc-skills">${j.topSkills.map(s => `<span class="jc-sk">${s}</span>`).join('')}</div>` : ''}`;

  return `<div class="job-card ${j.source === 'local' ? 'jobsync-job' : ''} ${m >= 82 ? 'top' : ''}" style="animation-delay:${i * 50}ms${j.source === 'local' ? ';border:1px solid rgba(16,185,129,.35)' : ''}">
  <div class="jc-head">
    <div class="jc-left">
      <div class="jc-co"><div class="jc-av">${(j.company || 'CO').slice(0, 2).toUpperCase()}</div><span class="jc-coname">${j.company}</span></div>
      <div class="jc-title">${j.title}</div>
      <div class="jc-tags">
        <span class="jc-tag">📍 ${j.location}</span>
        ${j.source === 'local' ? `<span class="jc-tag" style="background:rgba(16,185,129,.12);color:#34d399;">JobSync</span>` : (j.portal ? `<span class="jc-tag" style="background:rgba(99,102,241,.12);color:#818cf8;">${j.portal}</span>` : '')}
        ${j.type ? `<span class="jc-tag">${j.type}</span>` : ''}
        ${j.posted ? `<span class="jc-tag">🕐 ${j.posted}</span>` : ''}
      </div>
      ${j.salary ? `<div class="jc-sal">${j.salary}</div>` : ''}
      <div class="jc-btns">
        ${applyBtn}
        ${saveBtn}
      </div>
    </div>
    ${scoreBlock}
  </div>
  <div class="jc-foot">${whyBlock}</div>
  </div>`;
}

function buildJobSavePayload(j) {
  const noteParts = [];
  if (j.whyMatch) noteParts.push(`Why match: ${j.whyMatch}`);
  if (j.matchScore != null) noteParts.push(`Match score: ${j.matchScore}%`);
  if ((j.topSkills || []).length) noteParts.push(`Skills: ${j.topSkills.join(', ')}`);
  return {
    jobTitle: j.title,
    company: j.company,
    location: j.location || '',
    applyLink: j.applyLink || '',
    portal: j.portal || '',
    jobType: j.type || '',
    posted: j.posted || '',
    matchScore: j.matchScore ?? null,
    topSkills: j.topSkills || [],
    salary: j.salary || '',
    status: 'saved',
    notes: noteParts.join('\n')
  };
}

async function saveJobToTracker(index) {
  const j = window._lastSearchJobs?.[index];
  if (!j || j.blurred) return;
  
  // If guest, simulate saving locally in localStorage
  if (!getToken() || getToken() === 'sim_token_xyz') {
    let localSaved = JSON.parse(localStorage.getItem('sim_saved_jobs') || '[]');
    const exists = localSaved.find(s => s.jobId === j.id);
    if (exists) {
      alert(`Already saved "${j.title}"!`);
      return;
    }
    localSaved.push({
      id: 'sv_sim_' + Date.now(),
      jobId: j.id,
      savedAt: new Date().toISOString(),
      job: {
        id: j.id,
        title: j.title,
        companyName: j.company,
        location: j.location,
        salary: j.salary
      }
    });
    localStorage.setItem('sim_saved_jobs', JSON.stringify(localSaved));
    alert(`Saved "${j.title}" at ${j.company} to your local Saved Jobs!`);
    return;
  }

  try {
    const res = await fetchAPI('/api/seeker/saved-jobs', {
      method: 'POST',
      body: JSON.stringify({ 
        jobId: j.id,
        jobDetails: {
          id: j.id,
          title: j.title,
          companyName: j.company,
          location: j.location,
          salary: j.salary
        }
      })
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || 'Could not save job');
      return;
    }
    alert(`Saved "${j.title}" at ${j.company} to your Saved Jobs!`);
  } catch (e) {
    alert(handleApiAuthError(e) || 'Save failed. Make sure the server is running (npm start).');
  }
}

async function applyJob(j, event) {
  const jobSource = j.jobSource || (j.postedBy === 'admin' ? 'admin' : 'recruiter');
  const applyUrl = j.applyLink || j.job_apply_link || j.applyUrl;
  const hasApplyUrl = applyUrl && applyUrl !== '#' && applyUrl.trim() !== '';

  if (jobSource === 'admin' && hasApplyUrl) {
    let dest = applyUrl.trim();
    if (!/^https?:\/\//i.test(dest)) dest = 'https://' + dest;
    window.open(dest, '_blank', 'noopener,noreferrer');
    return;
  }

  const btn = event?.target;
  if (btn) { btn.disabled = true; btn.textContent = 'Applying...'; }

  // Guest simulation if not logged in
  if (!getToken() || getToken() === 'sim_token_xyz') {
    setTimeout(() => {
      if (btn) {
        btn.textContent = '✓ Applied';
        btn.style.background = 'rgba(74,222,128,.2)';
        btn.style.color = '#4ade80';
        btn.style.borderColor = '#4ade80';
        btn.disabled = true;
      }
      const isRedirect = (j.applyLink && j.applyLink !== '#' && j.applyLink.startsWith('http')) || (jobSource === 'admin' && hasApplyUrl);
      if (isRedirect) {
        let dest = applyUrl || j.applyLink;
        if (dest && dest !== '#') {
          if (!/^https?:\/\//i.test(dest.trim())) dest = 'https://' + dest.trim();
          window.location.href = dest;
        }
      } else {
        alert(`🎉 Applied simulated to "${j.title}" at ${j.company}!`);
      }
    }, 400);
    return;
  }

  try {
    const res = await fetchAPI('/api/jobs/apply', {
      method: 'POST',
      body: JSON.stringify({ jobId: j.id })
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || 'Could not apply to this job.');
      if (btn) { btn.disabled = false; btn.textContent = 'Apply Now →'; }
      return;
    }
    if (btn) {
      btn.textContent = '✓ Applied';
      btn.style.background = 'rgba(74,222,128,.2)';
      btn.style.color = '#4ade80';
      btn.style.borderColor = '#4ade80';
      btn.disabled = true;
    }

    const isRedirect = (j.applyLink && j.applyLink !== '#' && j.applyLink.startsWith('http')) || (jobSource === 'admin' && hasApplyUrl);
    if (isRedirect) {
      let dest = applyUrl || j.applyLink;
      if (dest && dest !== '#') {
        if (!/^https?:\/\//i.test(dest.trim())) {
          dest = 'https://' + dest.trim();
        }
        window.location.href = dest;
      }
    } else {
      alert(`🎉 Applied to "${j.title}" at ${j.company}! Track it in your Application Tracker.`);
    }
  } catch (e) {
    if (btn) { btn.disabled = false; btn.textContent = 'Apply Now →'; }
    alert(handleApiAuthError(e) || 'Application failed. Make sure you are logged in.');
  }
}

function renderAtsResults(d) {
  const sc = d.overallScore || 0;
  const col = sc >= 75 ? '#4ade80' : sc >= 55 ? '#fbbf24' : '#f87171';
  let html = `<div style="margin-top:1.5rem">
    <div class="ats-score-wrap">
      <div class="ats-circle"><div class="ats-num" style="color:${col}">${sc}</div><div class="ats-sub">/ 100</div></div>
      <div class="ats-grade" style="color:${col}">${d.grade || ''}</div>
      <div class="ats-summary">${d.summary || ''}</div>
    </div>
    
    <div class="divider"></div>
    <div style="font-size:.72rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#555;margin-bottom:.8rem">Section Breakdown</div>
    ${(d.sections || []).map(s => {
      const c = s.score >= 75 ? '#4ade80' : s.score >= 55 ? '#fbbf24' : '#f87171';
      return `<div class="ats-section"><div class="ats-sec-top"><span class="ats-sec-name">${s.name}</span><span class="ats-sec-score" style="color:${c}">${s.score}/100</span></div><div class="prog"><div class="prog-fill" style="width:${s.score}%;background:${c}"></div></div><div class="ats-fb">${s.feedback}</div></div>`;
    }).join('')}
    
    <div class="divider"></div>
    <div style="font-size:.72rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#555;margin-bottom:.8rem">Suggestions</div>
    ${(d.suggestions || []).map(s => {
      const isObj = typeof s === 'object' && s !== null;
      const text = isObj ? s.text : s;
      const type = isObj ? s.type : 'info';
      const cls = type === 'critical' ? 'sug-c' : type === 'warning' ? 'sug-w' : 'sug-g';
      const icon = type === 'critical' ? '✕' : type === 'warning' ? '△' : '✓';
      return `<div class="sug-item ${cls}">${icon} ${text}</div>`;
    }).join('')}
    
    ${d.missingKeywords?.length ? `<div class="divider"></div><div><div style="font-size:.72rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#f87171;margin-bottom:.5rem">Missing Keywords</div><div class="jc-skills">${d.missingKeywords.map(k => `<span class="jc-sk" style="color:#f87171">${k}</span>`).join('')}</div></div>` : ''}
    ${d.strongKeywords?.length ? `<div style="margin-top:.8rem"><div style="font-size:.72rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#4ade80;margin-bottom:.5rem">Strong Keywords</div><div class="jc-skills">${d.strongKeywords.map(k => `<span class="jc-sk" style="color:#4ade80">${k}</span>`).join('')}</div></div>` : ''}`;

  if (d.gated) {
    html += `
      <div class="upgrade-banner" style="margin-top:2rem;">
        <h3>⭐ Get Brief AI Match Details & Premium Coaching</h3>
        <p>${d.message || 'Upgrade to Premium Pro to unlock customized keyword optimization, matching job indicators, and unlimited resume re-writing.'}</p>
        <button type="button" class="btn" style="width:auto;margin:0 auto" onclick="showUpgradeModal('atsFullReport')">Upgrade to Pro Now →</button>
      </div>`;
  }

  html += `</div>`;
  return html;
}

async function doATS() {
  const resume = document.getElementById('ats-text').value.trim();
  if (!resume) { alert('Please upload your resume first.'); return; }
  if (!requireLogin('ATS Score Check')) return;
  const jd = document.getElementById('ats-jd').value.trim(), role = document.getElementById('ats-role').value.trim();
  busy('ats', true, 'Analysing...'); load('ats', true); setErr('ats', ''); document.getElementById('ats-results').innerHTML = '';
  try {
    const res = await fetchAPI('/api/ats/check', {
      method: 'POST',
      body: JSON.stringify({ resume, jd, role })
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      if (res.status === 429 && errData.upgrade) {
        showUpgradeModal('atsChecks', errData.message);
        setErr('ats', errData.message);
        return;
      }
      throw new Error(errData.message || errData.error || `HTTP ${res.status}`);
    }
    const d = await res.json();
    document.getElementById('ats-results').innerHTML = renderAtsResults(d);
    document.getElementById('ats-results').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) { setErr('ats', handleApiAuthError(e) || e.message); }
  finally { busy('ats', false, 'Check ATS Score →'); load('ats', false); }
}

// ── RESUME TEMPLATES PARSING & RENDERING ──
function parseResumeText(text) {
  // Clean up conversational LLM intros/outros
  text = text.replace(/^(here is|sure|certainly|below is|here's|this is|i have|as requested)[\s\S]*?:/i, '').trim();
  text = text.replace(/^here is the (rewritten|improved|tailored|fresher) resume:?/i, '').trim();
  text = text.replace(/^(here is|below is) the resume for[\s\S]*?:/i, '').trim();
  text = text.replace(/\n\s*Note:[\s\S]*$/i, '').trim();

  const lines = text.split('\n');
  const sections = [];
  let currentSection = { type: 'header', title: 'HEADER', lines: [] };

  const sectionKeywords = [
    'summary', 'professional summary', 'profile', 'objective', 'about me',
    'experience', 'work experience', 'employment history', 'professional experience', 'work history',
    'skills', 'technical skills', 'core competencies', 'skills & technologies', 'technologies', 'expertise',
    'education', 'academic background', 'education & credentials',
    'projects', 'key projects', 'personal projects', 'academic projects',
    'certifications', 'awards', 'languages', 'publications', 'interests'
  ];

  for (let line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const cleanLine = trimmed.replace(/^#+\s*/, '').replace(/\*+/g, '').replace(/:$/, '').trim();
    const isMarkdownHeader = trimmed.startsWith('#') || trimmed.startsWith('##') || trimmed.startsWith('###');
    
    const lowerClean = cleanLine.toLowerCase();
    const isKeywordHeader = sectionKeywords.some(kw => lowerClean === kw) || 
                            (cleanLine.length > 2 && cleanLine.length < 35 && cleanLine.toUpperCase() === cleanLine && /^[A-Z\s&,-]+$/.test(cleanLine));

    if (isMarkdownHeader || isKeywordHeader) {
      if (currentSection.lines.length > 0) {
        sections.push(currentSection);
      }
      let secType = 'general';
      if (lowerClean.includes('summary') || lowerClean.includes('profile') || lowerClean.includes('objective')) secType = 'summary';
      else if (lowerClean.includes('skill') || lowerClean.includes('competencies') || lowerClean.includes('technologies')) secType = 'skills';
      else if (lowerClean.includes('experience') || lowerClean.includes('employment') || lowerClean.includes('history')) secType = 'experience';
      else if (lowerClean.includes('education')) secType = 'education';
      else if (lowerClean.includes('project')) secType = 'projects';
      
      currentSection = { type: secType, title: cleanLine, lines: [] };
    } else {
      currentSection.lines.push(trimmed);
    }
  }
  if (currentSection.lines.length > 0) {
    sections.push(currentSection);
  }

  if (sections.length > 0 && sections[0].title === 'HEADER') {
    sections[0].type = 'header';
  }

  return sections;
}

function renderResumeHTML(sections, templateType, rawText = '') {
  if (templateType === 'original') {
    return `<div class="tmpl-original" style="font-family: monospace, Courier, monospace; font-size: 0.82rem; line-height: 1.6; white-space: pre-wrap; color: #334155; padding: 0.5rem 0;">${rawText.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>`;
  }
  let html = '';

  const headerSec = sections.find(s => s.type === 'header');
  let name = 'Applicant Name';
  let title = 'Professional';
  let contacts = [];
  
  if (headerSec && headerSec.lines.length > 0) {
    name = headerSec.lines[0].replace(/\*+/g, '').trim();
    if (headerSec.lines.length > 1) {
      const line2 = headerSec.lines[1].replace(/\*+/g, '').trim();
      if (line2.includes('@') || line2.includes('|') || /\d/.test(line2)) {
        contacts = line2.split(/[|•]/).map(c => c.trim());
      } else {
        title = line2;
        if (headerSec.lines.length > 2) {
          contacts = headerSec.lines.slice(2).flatMap(l => l.split(/[|•]/).map(c => c.trim()));
        }
      }
    }
  }

  contacts = contacts.filter(c => c.length > 0);

  const formatBodyLines = (lines) => {
    let listOpen = false;
    let out = '';
    for (let l of lines) {
      const cleanLine = l.replace(/^[-*•]\s*/, '').replace(/\*+/g, '').trim();
      if (l.trim().startsWith('-') || l.trim().startsWith('*') || l.trim().startsWith('•')) {
        if (!listOpen) {
          out += '<ul style="margin: 0.25rem 0 0.5rem 1.1rem; padding: 0;">';
          listOpen = true;
        }
        out += `<li style="margin-bottom: 0.25rem;">${cleanLine}</li>`;
      } else {
        if (listOpen) {
          out += '</ul>';
          listOpen = false;
        }
        out += `<p style="margin: 0 0 0.5rem 0;">${l.replace(/\*+/g, '')}</p>`;
      }
    }
    if (listOpen) out += '</ul>';
    return out;
  };

  const otherSections = sections.filter(s => s.type !== 'header');

  if (templateType === 'modern') {
    html += `<div class="tmpl-modern">
      <div class="resume-header">
        <h1 class="resume-name">${name}</h1>
        <div class="resume-title">${title}</div>
        <div class="resume-contacts">
          ${contacts.map(c => `<span>${c}</span>`).join(' • ')}
        </div>
      </div>`;

    for (let sec of otherSections) {
      html += `<div class="resume-section">
        <div class="resume-section-title">${sec.title}</div>
        <div class="resume-section-content">${formatBodyLines(sec.lines)}</div>
      </div>`;
    }
    html += `</div>`;
  } 
  else if (templateType === 'executive') {
    html += `<div class="tmpl-executive">
      <div class="resume-header">
        <h1 class="resume-name">${name}</h1>
        <div class="resume-title">${title}</div>
        <div class="resume-contacts">
          ${contacts.map(c => `<span>${c}</span>`).join('  |  ')}
        </div>
      </div>`;

    for (let sec of otherSections) {
      html += `<div class="resume-section">
        <div class="resume-section-title">${sec.title}</div>
        <div class="resume-section-content">${formatBodyLines(sec.lines)}</div>
      </div>`;
    }
    html += `</div>`;
  } 
  else if (templateType === 'creative') {
    const sidebarTypes = ['skills', 'education'];
    const sidebarSections = otherSections.filter(s => sidebarTypes.includes(s.type));
    const mainSections = otherSections.filter(s => !sidebarTypes.includes(s.type));

    html += `<div class="tmpl-creative">
      <div class="resume-header">
        <h1 class="resume-name">${name}</h1>
        <div class="resume-title">${title}</div>
        <div class="resume-contacts">
          ${contacts.map(c => `<span>${c}</span>`).join('  |  ')}
        </div>
      </div>
      <div class="resume-container">
        <div class="resume-sidebar">`;

    for (let sec of sidebarSections) {
      if (sec.type === 'skills') {
        const allSkills = sec.lines.flatMap(l => l.split(/[,;|•]/)).map(s => s.trim()).filter(s => s.length > 0);
        html += `<div class="resume-section">
          <div class="resume-section-title">${sec.title}</div>
          <div style="display:flex; flex-wrap:wrap; gap:0.4rem; margin-top:0.4rem;">
            ${allSkills.map(sk => `<span style="background:#f1f5f9; color:#1e1b4b; padding:0.25rem 0.5rem; border-radius:4px; font-size:0.75rem; font-weight:600; border:1px solid #e2e8f0;">${sk}</span>`).join('')}
          </div>
        </div>`;
      } else {
        html += `<div class="resume-section">
          <div class="resume-section-title">${sec.title}</div>
          <div class="resume-section-content">${formatBodyLines(sec.lines)}</div>
        </div>`;
      }
    }

    if (sidebarSections.length === 0) {
      const edu = otherSections.find(s => s.type === 'education');
      if (edu) {
        html += `<div class="resume-section">
          <div class="resume-section-title">${edu.title}</div>
          <div class="resume-section-content">${formatBodyLines(edu.lines)}</div>
        </div>`;
      }
    }

    html += `</div>
        <div class="resume-main">`;

    for (let sec of mainSections) {
      if (sidebarSections.length === 0 && sec.type === 'education') continue;
      html += `<div class="resume-section">
        <div class="resume-section-title">${sec.title}</div>
        <div class="resume-section-content">${formatBodyLines(sec.lines)}</div>
      </div>`;
    }

    html += `</div>
      </div>
    </div>`;
  }

  return html;
}

window.selectResumeTemplate = function(type) {
  window._selectedTemplate = type;
  document.querySelectorAll('.template-card').forEach(el => el.classList.remove('active'));
  const activeBtn = document.getElementById(`tmpl-btn-${type}`);
  if (activeBtn) activeBtn.classList.add('active');

  const text = window._latestResumeText || '';
  const parsed = parseResumeText(text);
  const html = renderResumeHTML(parsed, type, text);
  const container = document.getElementById('res-preview-container');
  if (container) {
    container.innerHTML = html;
  }
};

async function doResume() {
  const input = document.getElementById('res-text').value.trim() || document.getElementById('res-manual').value.trim();
  const role = document.getElementById('res-role').value.trim();
  if (!input) { alert('Upload a resume or describe yourself.'); return; }
  if (!role) { alert('Enter target role.'); return; }
  if (!requireLogin('Resume Builder')) return;
  const mode = document.querySelector('#res-chips .chip.on')?.dataset.v || 'rewrite';
  busy('res', true, 'Writing...'); load('res', true); setErr('res', ''); document.getElementById('res-results').innerHTML = '';
  try {
    const res = await fetchAPI('/api/resume/generate', {
      method: 'POST',
      body: JSON.stringify({
        input,
        role,
        mode,
        company: document.getElementById('res-company').value,
        jd: document.getElementById('res-jd').value
      })
    });

    if (res.status === 429 || res.status === 403) {
      const errData = await res.json();
      showUpgradeModal('resumeGeneration', errData.message);
      return;
    }
    if (!res.ok) {
      const errData = await res.json();
      throw new Error(errData.error || `HTTP ${res.status}`);
    }
    const d = await res.json();
    const text = d.resume;
    window._latestResumeText = text;
    window._selectedTemplate = 'modern';
    const parsed = parseResumeText(text);
    const initialHtml = renderResumeHTML(parsed, 'modern');

    document.getElementById('res-results').innerHTML = `<div style="margin-top:1.5rem">
      <div class="info-box" style="margin-bottom:1rem;background:rgba(251,191,36,0.06);border-color:rgba(251,191,36,0.25);">
        <strong style="color:#fbbf24;display:block;margin-bottom:0.25rem;">✨ AI Resume Layout & Content Improvements:</strong>
        <ul style="margin:0;padding-left:1.15rem;font-size:0.8rem;color:var(--g1);line-height:1.5;">
          <li><strong>Preserved Styling:</strong> The formatting layout and outline hierarchy of your uploaded resume have been kept exactly.</li>
          <li><strong>Role Tailored:</strong> Skill phrasing, summary objective, and project points were professionally optimized for <strong>"${role}"</strong>.</li>
          <li><strong>ATS Enhancements:</strong> Upgraded phrasing with action verbs and key measurable achievements to maximize ATS score checks.</li>
        </ul>
      </div>

      <!-- Choose Resume Template Section -->
      <div style="margin: 1.5rem 0 1.2rem;">
        <div style="font-size:.85rem;font-weight:600;color:#fff;margin-bottom:0.6rem">Choose Resume Template</div>
        <div class="resume-template-selector">
          <div class="template-card active" onclick="selectResumeTemplate('modern')" id="tmpl-btn-modern">
            <div class="template-card-icon">⚡</div>
            <div class="template-card-name">Modern Minimalist</div>
            <div class="template-card-desc">Clean, direct, standard tech styling</div>
          </div>
          <div class="template-card" onclick="selectResumeTemplate('executive')" id="tmpl-btn-executive">
            <div class="template-card-icon">💼</div>
            <div class="template-card-name">Professional Executive</div>
            <div class="template-card-desc">Serif fonts, traditional elegant look</div>
          </div>
          <div class="template-card" onclick="selectResumeTemplate('creative')" id="tmpl-btn-creative">
            <div class="template-card-icon">🎨</div>
            <div class="template-card-name">Creative Tech</div>
            <div class="template-card-desc">Vibrant gradients, column layout</div>
          </div>
        </div>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:.8rem">
        <div style="font-size:.82rem;font-weight:600;color:#fff">Your Resume Preview</div>
        <button class="copy-btn" onclick="copyRes()">Copy Text</button>
      </div>
      
      <!-- Styled Preview Container -->
      <div class="resume-preview-container" id="res-preview-container">
        ${initialHtml}
      </div>
      <div style="display:none;" id="res-out">${text}</div>
      
      <div style="display:flex;gap:.5rem;margin-top:1rem;flex-wrap:wrap;">
        <button class="btn btn-ghost btn-sm" onclick="doResume()">Regenerate</button>
        <button class="btn btn-sm" onclick="triggerDownload('pdf')">Download PDF</button>
        <button class="btn btn-ghost btn-sm" onclick="triggerDownload('docx')">Download Word</button>
        <button class="btn btn-ghost btn-sm" id="add-profile-btn" onclick="addToProfile()">👤 Add to Profile</button>
      </div>`;
  } catch (e) { setErr('res', e.message); }
  finally { busy('res', false, 'Generate Resume →'); load('res', false); }
}
function copyRes() { const el = document.getElementById('res-out'); if (el) { navigator.clipboard.writeText(el.innerText); alert('Copied!'); } }

async function triggerDownload(explicitFormat) {
  if (!requireLogin('Resume Download')) return;
  
  // Set button loading states
  const downloadBtns = document.querySelectorAll('button[onclick^="triggerDownload"]');
  const originalHtmls = Array.from(downloadBtns).map(btn => btn.innerHTML);
  downloadBtns.forEach(btn => {
    btn.disabled = true;
    btn.innerHTML = `<span class="spin" style="display:inline-block;width:12px;height:12px;border:2px solid #fff;border-top-color:transparent;border-radius:50%;margin-right:5px;animation:spin 1s linear infinite;"></span> Exporting...`;
  });

  try {
    const res = await fetchAPI('/api/resume/download', { method: 'POST' });
    if (res.status === 429 || res.status === 403) {
      const errData = await res.json();
      showUpgradeModal('resumeDownload', errData.message);
      return;
    }
    
    const text = window._latestResumeText || document.getElementById('res-out')?.textContent || '';
    if (!text.trim()) {
      throw new Error('Resume content is empty. Please generate a resume first.');
    }
    
    const targetFormat = explicitFormat || localStorage.getItem('last_uploaded_resume_ext') || 'pdf';
    const lastName = localStorage.getItem('last_uploaded_resume_name') || 'my-resume.txt';
    
    let downloadName = 'my-resume.txt';

    if (targetFormat === 'pdf') {
      downloadName = lastName.replace(/\.[^/.]+$/, "") + '-ai-built.pdf';
      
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
      
      try {
        await html2pdf().set(opt).from(element).save();
      } finally {
        wrapper.remove();
      }
      alert(`Generated and downloaded PDF formatting matches style: ${downloadName}`);
      return;
    }

    if (targetFormat === 'docx') {
      downloadName = lastName.replace(/\.[^/.]+$/, "") + '-ai-built.docx';
      const parsed = parseResumeText(text);
      const html = renderResumeHTML(parsed, window._selectedTemplate || 'modern', text);
      const docxHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
        <head>
          <title>Resume</title>
          <style>
            body { font-family: Arial, sans-serif; font-size: 11pt; line-height: 1.5; color: #1e293b; padding: 20px; }
            h1 { font-size: 22pt; font-weight: bold; margin-bottom: 5px; color: #0f172a; }
            h2, h3 { font-size: 14pt; font-weight: bold; border-bottom: 1px solid #cbd5e1; padding-bottom: 3px; margin-top: 15px; margin-bottom: 10px; color: #0f172a; }
            ul { margin: 5px 0 10px 20px; }
            li { margin-bottom: 3px; }
            p { margin: 0 0 8px 0; }
          </style>
        </head>
        <body>${html}</body></html>`;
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
    downloadName = lastName.replace(/\.[^/.]+$/, "") + '-ai-built.' + targetFormat;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = downloadName;
    a.click();
    URL.revokeObjectURL(a.href);
    alert(`Downloaded resume: ${downloadName}`);
  } catch (err) {
    console.error("PDF Export failed:", err);
    alert(handleApiAuthError(err) || "Export failed: " + err.message);
  } finally {
    // Restore button states
    downloadBtns.forEach((btn, index) => {
      btn.disabled = false;
      btn.innerHTML = originalHtmls[index];
    });
  }
}

async function addToProfile() {
  const text = window._latestResumeText || document.getElementById('res-out')?.textContent || '';
  if (!text.trim()) {
    alert('No resume content to add. Please generate a resume first.');
    return;
  }
  
  const btn = document.getElementById('add-profile-btn');
  const originalHtml = btn ? btn.innerHTML : '👤 Add to Profile';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<span class="spin" style="display:inline-block;width:12px;height:12px;border:2px solid #fff;border-top-color:transparent;border-radius:50%;margin-right:5px;animation:spin 1s linear infinite;"></span> Saving...`;
  }
  
  try {
    const getRes = await fetchAPI('/api/profile');
    if (!getRes.ok) throw new Error('Could not fetch profile');
    const profileData = await getRes.json();
    
    const role = document.getElementById('res-role')?.value?.trim() || 'AI Generated Resume';
    
    if (!profileData.profile) profileData.profile = {};
    profileData.profile.resumeText = text;
    profileData.profile.latestResumeRole = role;
    profileData.profile.latestResumeDate = new Date().toISOString();
    
    const putRes = await fetchAPI('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(profileData)
    });
    
    if (!putRes.ok) throw new Error('Could not save profile');
    
    alert('✓ Success! This resume has been set as your active profile resume and parsed into your dashboard.');
  } catch (err) {
    console.error(err);
    alert('Failed to add to profile: ' + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = originalHtml;
    }
  }
}


const TIPS_TOPIC_LABELS = {
  interview: 'Interview Prep',
  salary: 'Salary Negotiation',
  linkedin: 'LinkedIn Profile',
  switch: 'Career Switch',
  fresher: 'Fresher Guide',
  promotion: 'Get Promoted'
};

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function formatTipsInline(s) {
  return escapeHtml(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');
}

function formatTipsHtml(text) {
  const lines = String(text).replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let inList = false;
  let listType = null;

  const closeList = () => {
    if (inList) {
      out.push(listType === 'ol' ? '</ol>' : '</ul>');
      inList = false;
      listType = null;
    }
  };

  for (const line of lines) {
    const t = line.trim();
    if (!t) {
      closeList();
      continue;
    }

    const heading = t.match(/^#{1,3}\s+(.+)$/);
    if (heading) {
      closeList();
      out.push(`<h3 class="tips-h3">${formatTipsInline(heading[1])}</h3>`);
      continue;
    }

    const titled = t.match(/^([A-Z][A-Za-z\s/&]+):\s*(.+)$/);
    if (titled && t.length < 120 && !titled[2].includes('http')) {
      closeList();
      out.push(`<h4 class="tips-h4">${formatTipsInline(titled[1])}</h4>`);
      out.push(`<p class="tips-p">${formatTipsInline(titled[2])}</p>`);
      continue;
    }

    const numbered = t.match(/^\d+[\.\)]\s+(.+)$/);
    if (numbered) {
      if (!inList || listType !== 'ol') {
        closeList();
        out.push('<ol class="tips-list">');
        inList = true;
        listType = 'ol';
      }
      out.push(`<li>${formatTipsInline(numbered[1])}</li>`);
      continue;
    }

    const bullet = t.match(/^[-•*]\s+(.+)$/);
    if (bullet) {
      if (!inList || listType !== 'ul') {
        closeList();
        out.push('<ul class="tips-list">');
        inList = true;
        listType = 'ul';
      }
      out.push(`<li>${formatTipsInline(bullet[1])}</li>`);
      continue;
    }

    closeList();
    out.push(`<p class="tips-p">${formatTipsInline(t)}</p>`);
  }
  closeList();
  return out.join('\n');
}

function renderTipsResult(topic, text) {
  const label = TIPS_TOPIC_LABELS[topic] || 'Career Advice';
  const role = document.getElementById('t-role')?.value.trim() || '';
  const target = document.getElementById('t-target')?.value.trim() || '';
  const meta = [role && `Role: ${escapeHtml(role)}`, target && `Goal: ${escapeHtml(target)}`].filter(Boolean).join(' · ');

  return `<div class="tips-result">
    <div class="result-hdr">
      <div>
        <div class="result-hdr-title">💡 ${label}</div>
        ${meta ? `<div class="result-hdr-meta">${meta}</div>` : ''}
      </div>
      <button type="button" class="copy-btn" onclick="copyTipsResult()">📋 Copy</button>
    </div>
    <div class="tips-card">
      <div class="tips-body" id="tips-body-content">${formatTipsHtml(text)}</div>
    </div>
    <button type="button" class="btn btn-ghost" style="margin-top:1rem;width:auto" onclick="doTips()">Ask Again</button>
  </div>`;
}

function copyTipsResult() {
  const el = document.getElementById('tips-body-content');
  if (!el) return;
  navigator.clipboard.writeText(el.innerText).then(() => {
    const btn = document.querySelector('.tips-result .copy-btn');
    if (btn) {
      const prev = btn.textContent;
      btn.textContent = '✓ Copied';
      setTimeout(() => { btn.textContent = prev; }, 2000);
    }
  }).catch(() => alert('Could not copy. Select the text manually.'));
}

async function doTips() {
  const q = document.getElementById('t-q').value.trim();
  if (!q) { alert('Please enter your question.'); return; }
  if (!requireLogin('Career Tips')) return;
  const topic = document.querySelector('#tips-chips .chip.on')?.dataset.v || 'interview';

  const premiumTopics = ['salary', 'linkedin', 'switch', 'promotion'];
  if (premiumTopics.includes(topic) && window.userPlan !== 'premium') {
    showUpgradeModal('recommendations', 'Advanced coaching topics require a Premium subscription.');
    return;
  }

  const tmap = { interview: 'interview preparation', salary: 'salary negotiation', linkedin: 'LinkedIn optimisation', switch: 'career switching', fresher: 'fresher job search', promotion: 'getting promoted' };
  busy('t', true, 'Thinking...'); load('t', true); setErr('t', ''); document.getElementById('t-results').innerHTML = '';
  try {
    const text = await groq(`You are an expert career coach for Indian IT professionals. Topic: ${tmap[topic]}.
Current role: ${document.getElementById('t-role').value || 'not specified'}
Target/goal: ${document.getElementById('t-target').value || 'not specified'}
Question: ${q}

Reply with clear structure:
- Use ## for main sections (3-5 sections)
- Use bullet points (-) for lists
- Use numbered steps (1. 2. 3.) for action plans
- Keep advice practical with Indian context (INR, Indian companies, campus/off-campus where relevant)
- Be concise but complete`, 2500);
    document.getElementById('t-results').innerHTML = renderTipsResult(topic, text);
    document.getElementById('t-results').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) { setErr('t', e.message); }
  finally { busy('t', false, 'Get Advice →'); load('t', false); }
}

// --- Auth & navigation ---
const PAGE_ROUTES = {
  home: 'index.html',
  search: 'search.html',
  ats: 'ats.html',
  resume: 'resume.html',
  tips: 'tips.html',
  blog: 'blog.html',
  article: 'article.html',
  latest: 'latest.html',
  login: 'login.html',
  signup: 'signup.html',
  profile: 'profile.html',
  pricing: 'pricing.html',
  'cover-letter': 'cover-letter.html',
  job: 'job.html',
  admin: 'admin.html'
};

const AUTH_PAGES = ['login.html', 'signup.html'];
const PROTECTED_PAGES = ['profile.html', 'cover-letter.html'];

function go(page) {
  const file = PAGE_ROUTES[page];
  if (file) window.location.href = file;
}

function getToken() { return localStorage.getItem('token'); }

function getAuthRedirect(fallback = 'index.html') {
  const next = new URLSearchParams(window.location.search).get('next');
  if (next && /^[a-z0-9._-]+\.html$/i.test(next) && !next.includes('..')) return next;
  return fallback;
}

function loginUrl(nextPage) {
  const next = nextPage || window.location.pathname.split('/').pop() || 'index.html';
  if (AUTH_PAGES.includes(next)) return 'login.html';
  return `login.html?next=${encodeURIComponent(next)}`;
}

function redirectAfterAuth() {
  window.location.href = getAuthRedirect('index.html');
}

function currentPageName() {
  return window.location.pathname.split('/').pop() || 'index.html';
}

function isAuthEndpoint(url) {
  return url === '/api/auth/login' || url === '/api/auth/signup' || url === '/api/auth/google' || url.startsWith('/api/auth/google');
}

async function completeAuthLogin(data) {
  clearSimulatedAuth();
  localStorage.setItem('token', data.token);
  if (data.user?.isPremium) window.userPlan = 'premium';
  await checkAuth();
  redirectAfterAuth();
}

function loadGoogleScript() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) {
      resolve();
      return;
    }
    const existing = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', reject);
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

async function handleGoogleCredential(response) {
  if (!response?.credential) return;
  try {
    const res = await fetchAPI('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential: response.credential })
    });
    const data = await res.json();
    if (res.ok && data.token) {
      await completeAuthLogin(data);
      return;
    }
    alert(data.error || 'Google sign-in failed');
  } catch (e) {
    alert(handleApiAuthError(e) || e.message || 'Google sign-in failed');
  }
}
window.handleGoogleCredential = handleGoogleCredential;

async function demoGoogleSignIn() {
  try {
    const res = await fetchAPI('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential: 'demo' })
    });
    const data = await res.json();
    if (res.ok && data.token) {
      await completeAuthLogin(data);
    }
  } catch (e) {
    alert(handleApiAuthError(e) || 'Could not sign in. Run npm start and set GOOGLE_CLIENT_ID in .env');
  }
}
window.demoGoogleSignIn = demoGoogleSignIn;

async function initGoogleAuth() {
  const mount = document.getElementById('google-auth-mount');
  if (!mount) return;

  try {
    let clientId = '';
    let enabled = false;
    try {
      const res = await fetch('/api/auth/google/config');
      const cfg = await res.json();
      clientId = (cfg.clientId || '').trim();
      enabled = !!cfg.enabled;
    } catch (e) {
      /* server offline — show demo button */
    }

    if (!enabled || !clientId) {
      mount.innerHTML = `<button type="button" class="auth-google-fallback" onclick="demoGoogleSignIn()">
        <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="">
        Continue with Google
      </button>`;
      return;
    }

    await loadGoogleScript();
    const width = Math.min(380, mount.parentElement?.offsetWidth || 380);
    google.accounts.id.initialize({
      client_id: clientId.trim(),
      callback: handleGoogleCredential,
      auto_select: false,
      ux_mode: 'popup'
    });
    google.accounts.id.renderButton(mount, {
      theme: 'outline',
      size: 'large',
      width,
      text: 'continue_with',
      shape: 'pill'
    });
  } catch (e) {
    console.warn('Google auth init failed', e);
  }
}

/** Call before ATS, Resume, etc. Returns false and prompts login if needed. */
function requireLogin(featureName) {
  const token = getToken();
  if (token === 'sim_token_xyz') {
    localStorage.removeItem('token');
    clearSimulatedAuth();
  }
  if (!getToken()) {
    const page = currentPageName();
    const msg = featureName
      ? `Please log in to use ${featureName}.`
      : 'Please log in to continue.';
    if (confirm(msg + '\n\nGo to login now?')) {
      window.location.href = loginUrl(page);
    }
    return false;
  }
  return true;
}

function handleApiAuthError(err) {
  if (err.message === 'LOGIN_REQUIRED') {
    const page = currentPageName();
    if (confirm('Please log in to use this feature.\n\nGo to login now?')) {
      window.location.href = loginUrl(page);
    }
    return 'Please log in to continue.';
  }
  if (err.message === 'SESSION_EXPIRED') {
    if (confirm('Your session ended. Please log in again.\n\nGo to login now?')) {
      window.location.href = loginUrl(currentPageName());
    }
    return 'Session ended — please log in again.';
  }
  return err.message;
}

async function fetchAPI(url, options = {}) {
  const token = getToken();
  if (token === 'sim_token_xyz') {
    return handleSimulatedAPI(url, options);
  }

  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (token) {
    headers['Authorization'] = 'Bearer ' + token;
  }

  try {
    const res = await fetch(url, { ...options, headers });
    if (res.status === 401 && !isAuthEndpoint(url)) {
      const hadSession = !!token;
      localStorage.removeItem('token');
      showAuth(null);
      if (PROTECTED_PAGES.includes(currentPageName())) {
        window.location.href = loginUrl(currentPageName());
      }
      throw new Error(hadSession ? 'SESSION_EXPIRED' : 'LOGIN_REQUIRED');
    }
    return res;
  } catch (err) {
    if (err.message === 'SESSION_EXPIRED' || err.message === 'LOGIN_REQUIRED') throw err;
    const token = getToken();
    if (token && token !== 'sim_token_xyz') {
      throw err;
    }
    console.warn('Backend offline, using simulation for:', url);
    return handleSimulatedAPI(url, options);
  }
}

function clearSimulatedAuth() {
  localStorage.removeItem('token_sim_plan');
}

function handleSimulatedAPI(url, options) {
  const body = options.body ? JSON.parse(options.body) : {};
  const currentPlan = localStorage.getItem('token_sim_plan') || 'free';

  const createMockResponse = (data, status = 200) => {
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => data
    };
  };

  // 1. Profile Status
  if (url === '/api/auth/me') {
    const simPremium = currentPlan !== 'free' && (currentPlan === 'premium' || currentPlan.startsWith('premium_'));
    return createMockResponse({
      user: {
        id: 'sim_user_1',
        name: 'Demo Professional',
        email: 'professional@jobsync.ai',
        role: 'user',
        plan: currentPlan,
        isPremium: simPremium,
        subscription: { planId: simPremium ? currentPlan : null, status: simPremium ? 'active' : 'inactive', endDate: simPremium ? new Date(Date.now() + 90 * 86400000).toISOString() : null },
        usage: { resumeGenerationsToday: +(localStorage.getItem('sim_usage_gen') || 0), resumeDownloadsThisMonth: +(localStorage.getItem('sim_usage_dl') || 0) },
        stats: { savedJobs: 12, atsChecks: 4, resumesBuilt: 2 }
      }
    });
  }

  if (url === '/api/auth/google/config') {
    return createMockResponse({ enabled: false, clientId: '' });
  }

  // 2. Auth Login/Signup/Google Simulation
  if (url === '/api/auth/login' || url === '/api/auth/signup' || url === '/api/auth/google') {
    const simPremium = currentPlan !== 'free' && (currentPlan === 'premium' || String(currentPlan).startsWith('premium_'));
    localStorage.setItem('token', 'sim_token_xyz');
    return createMockResponse({
      token: 'sim_token_xyz',
      user: {
        id: 'sim_user_1',
        name: 'Demo Professional',
        email: 'professional@jobsync.ai',
        role: 'user',
        plan: currentPlan,
        isPremium: simPremium,
        authProvider: url === '/api/auth/google' ? 'google' : 'local'
      }
    });
  }

  // 3. Search Jobs — offline mode returns no fake listings (real jobs require the server + JSearch)
  if (url === '/api/jobs') {
    return createMockResponse({ jobs: [], totalCount: 0, source: 'offline', isPremium: false });
  }

  // 4. ATS Gated Report Simulation
  if (url === '/api/ats/check') {
    const simPremium = currentPlan !== 'free' && (currentPlan === 'premium' || String(currentPlan).startsWith('premium_'));
    const atsCount = +(localStorage.getItem('sim_usage_ats') || 0);
    if (!simPremium && atsCount >= 5) {
      return createMockResponse({
        error: 'Limit reached',
        upgrade: true,
        message: 'You\'ve used your 5 free ATS checks for today. Upgrade for unlimited checks and full reports.'
      }, 429);
    }

    const mockReport = {
      overallScore: 82,
      grade: 'Good',
      summary: 'Your resume shows strong proficiency in React and modern UI development frameworks. However, keyword optimization can be improved.',
      sections: [
        { name: 'Keyword Match', score: 85, feedback: 'Strong match for React, JavaScript, and TypeScript keywords.' },
        { name: 'Formatting', score: 90, feedback: 'Clean structured design with excellent readability profiles.' },
        { name: 'Work Experience', score: 80, feedback: 'Great chronological presentation of your frontend engineer positions.' }
      ],
      suggestions: [
        { type: 'critical', text: 'Add missing Docker and Kubernetes cloud keys to experience bullets.' },
        { type: 'warning', text: 'Incorporate active metrics to describe engineering outcomes.' },
        { type: 'good', text: 'Education and certifications formatting looks pristine!' }
      ],
      missingKeywords: ['Docker', 'Kubernetes', 'AWS', 'GraphQL'],
      strongKeywords: ['React', 'TypeScript', 'Redux', 'JavaScript']
    };

    localStorage.setItem('sim_usage_ats', String(atsCount + 1));

    if (!simPremium) {
      return createMockResponse({
        overallScore: mockReport.overallScore,
        grade: mockReport.grade,
        summary: mockReport.summary,
        gated: true,
        message: 'Upgrade to Premium for section breakdown, keywords, and detailed suggestions.'
      });
    }
    return createMockResponse({ ...mockReport, gated: false });
  }

  // 5. Resume Generation Sim & Limits
  if (url === '/api/resume/generate') {
    const genCount = +(localStorage.getItem('sim_usage_gen') || 0);
    if (currentPlan === 'free' && genCount >= 1) {
      return createMockResponse({ error: 'Limit reached', upgrade: true, message: 'You\'ve used your free resume generation for today. Upgrade for unlimited.' }, 429);
    }
    localStorage.setItem('sim_usage_gen', genCount + 1);
    return createMockResponse({ resume: `VEDANT SHUKLA\nReact & Full-Stack Developer\n\nSUMMARY\nHighly skilled frontend engineer specializing in React, state management, and modern Web frameworks.\n\nEXPERIENCE\nFrontend Developer at JobSyncAI (2024-Present)\n- Optimized workspace workflows reducing bundle size by 35%.\n- Integrated high-fidelity micro-interactions and premium glassmorphic stylesheets.\n\nTECHNICAL SKILLS\n- React, Redux, TailwindCSS, HTML5, CSS3, JavaScript, TypeScript` });
  }

  // 6. Resume Download Track
  if (url === '/api/resume/download') {
    const dlCount = +(localStorage.getItem('sim_usage_dl') || 0);
    if (currentPlan === 'free' && dlCount >= 2) {
      return createMockResponse({ error: 'Limit reached', upgrade: true, message: 'You\'ve used your free downloads this month. Upgrade for unlimited.' }, 429);
    }
    localStorage.setItem('sim_usage_dl', dlCount + 1);
    return createMockResponse({ success: true });
  }

  if (url === '/api/subscription/config') {
    return createMockResponse({
      enabled: false,
      keyId: null,
      message: 'Simulation mode — start the server with Razorpay keys for real payments.'
    });
  }

  if (url === '/api/subscription/create-order') {
    return createMockResponse({
      error: 'Payments unavailable',
      message: 'Simulation mode — connect to the live server for Razorpay checkout.'
    }, 503);
  }

  // 7. Verify subscription (simulation only — no signature check offline)
  if (url === '/api/subscription/verify') {
    return createMockResponse({
      error: 'Use the live server with Razorpay for payment verification'
    }, 503);
  }

  // 8. Application Tracker Sim
  if (url === '/api/applications') {
    let localApps = JSON.parse(localStorage.getItem('sim_tracker_apps') || '[]');
    if (!localApps.length) {
      localApps = [
        { id: 'app_1', jobTitle: 'React Developer', company: 'Google', location: 'Bangalore, IN', status: 'saved', salary: '₹22 LPA', notes: 'Referred by senior engineer' },
        { id: 'app_2', jobTitle: 'Software Engineer', company: 'Amazon', location: 'Hyderabad, IN', status: 'applied', salary: '₹25 LPA', notes: 'Applied via Naukri' },
        { id: 'app_3', jobTitle: 'UI Specialist', company: 'Microsoft', location: 'Noida, IN', status: 'interview', salary: '₹28 LPA', notes: 'Coding rounds scheduled for next Monday' }
      ];
      localStorage.setItem('sim_tracker_apps', JSON.stringify(localApps));
    }
    return createMockResponse(localApps);
  }

  if (url.startsWith('/api/applications/')) {
    const id = url.split('/').pop();
    let localApps = JSON.parse(localStorage.getItem('sim_tracker_apps') || '[]');
    const appIdx = localApps.findIndex(a => a.id === id);

    if (options.method === 'PUT') {
      if (appIdx !== -1) {
        localApps[appIdx] = { ...localApps[appIdx], ...body };
        localStorage.setItem('sim_tracker_apps', JSON.stringify(localApps));
        return createMockResponse(localApps[appIdx]);
      }
    }
    if (options.method === 'DELETE') {
      if (appIdx !== -1) {
        localApps.splice(appIdx, 1);
        localStorage.setItem('sim_tracker_apps', JSON.stringify(localApps));
        return createMockResponse({ success: true });
      }
    }
  }

  if (url === '/api/applications' && options.method === 'POST') {
    let localApps = JSON.parse(localStorage.getItem('sim_tracker_apps') || '[]');
    const newApp = { id: 'app_' + Date.now(), ...body };
    localApps.push(newApp);
    localStorage.setItem('sim_tracker_apps', JSON.stringify(localApps));
    return createMockResponse(newApp);
  }

  // Saved Jobs Sim
  if (url === '/api/seeker/saved-jobs') {
    let localSaved = JSON.parse(localStorage.getItem('sim_saved_jobs') || '[]');
    return createMockResponse(localSaved);
  }
  if (url.startsWith('/api/seeker/saved-jobs/')) {
    const idOrJobId = url.split('/').pop();
    let localSaved = JSON.parse(localStorage.getItem('sim_saved_jobs') || '[]');
    if (options.method === 'DELETE') {
      localSaved = localSaved.filter(s => s.jobId !== idOrJobId && s.id !== idOrJobId);
      localStorage.setItem('sim_saved_jobs', JSON.stringify(localSaved));
      return createMockResponse({ success: true });
    }
  }

  // 9. Cover Letter Sim
  if (url === '/api/cover-letter/generate') {
    return createMockResponse({
      coverLetter: `Dear Hiring Team,\n\nI am writing to express my strong interest in the ${body.jobTitle || 'Engineer'} position at ${body.company || 'your company'}. With my background in React, TypeScript, and high-performance Web app development, I am confident in my ability to make an immediate impact on your frontend engineering team.\n\nThroughout my career, I have focused on building highly optimized workspaces, sleek micro-interactions, and premium responsive layouts. I look forward to the possibility of discussing how my experience aligns with your division.\n\nSincerely,\nDemo Professional`
    });
  }

  // 10. Blogs (article SEO + listing)
  const mockBlogs = [
    { id: 'ats-guide-2026', title: 'How to Beat ATS in 2026', desc: 'Practical ATS resume tips for Indian job seekers — keywords, formatting, and score benchmarks.', author: 'JobSyncAI Team', date: '2026-05-01', tags: 'ATS,resume,job search', image: '' },
    { id: 'cover-letter-tips', title: 'AI Cover Letters That Get Interviews', desc: 'Write tailored cover letters faster with AI while staying authentic to your experience.', author: 'JobSyncAI Team', date: '2026-04-20', tags: 'cover letter,AI,career', image: '' }
  ];
  if (url === '/api/blogs') {
    return createMockResponse(mockBlogs);
  }
  if (url.startsWith('/api/blogs/')) {
    const id = decodeURIComponent(url.replace(/^\/api\/blogs\//, ''));
    const blog = mockBlogs.find(b => b.id === id);
    if (blog) return createMockResponse(blog);
    return createMockResponse({ error: 'Article not found' }, 404);
  }

  // 11. Latest Jobs Simulation (admin-curated style)
  if (url.startsWith('/api/latest-jobs')) {
    const mock = [
      { id: 'j1', employer_name: 'JobSyncAI', job_title: 'React Developer', job_city: 'Noida', job_employment_type: 'Full-time', job_min_salary: '₹12–18 LPA', job_apply_link: '#', job_required_skills: ['React', 'TypeScript'], featured: true, matchScore: 92 },
      { id: 'j2', employer_name: 'TechCorp', job_title: 'Full Stack Engineer', job_city: 'Bangalore', job_employment_type: 'Remote', job_min_salary: '₹18 LPA', job_apply_link: '#', job_required_skills: ['Node', 'React'], featured: true, matchScore: 85 },
      { id: 'j3', employer_name: 'StartupX', job_title: 'Frontend Intern', job_city: 'Remote', job_employment_type: 'Internship', job_min_salary: '₹25k/mo', job_apply_link: '#', job_required_skills: ['HTML', 'CSS'], featured: true, matchScore: 70 }
    ];
    return createMockResponse({ jobs: mock, interestsUsed: { skills: ['react'], titles: ['developer'] }, isPremium: currentPlan !== 'free' });
  }

  return createMockResponse({ error: 'Not simulated' }, 404);
}

async function checkAuth() {
  let token = getToken();
  if (token === 'sim_token_xyz') {
    localStorage.removeItem('token');
    clearSimulatedAuth();
    token = null;
  }
  if (!token) { showAuth(null); return; }
  try {
    const res = await fetchAPI('/api/auth/me');
    if (!res.ok) throw new Error();
    const data = await res.json();
    showAuth(data.user);
  } catch (e) {
    showAuth(null);
  }
}

function isPremiumPlan(plan) {
  return plan === 'premium' || (typeof plan === 'string' && plan.startsWith('premium'));
}

function mountUnifiedSidebar(user) {
  if (window.location.pathname.includes('/employer/') || window.location.pathname.includes('/admin/')) {
    return;
  }

  // Remove existing public sidebar if present
  const existingSidebar = document.getElementById('sidebar');
  if (existingSidebar) existingSidebar.remove();
  const existingOverlay = document.getElementById('overlay');
  if (existingOverlay) existingOverlay.remove();

  const isDashboardPage = window.location.pathname.includes('profile.html');
  if (isDashboardPage) {
    document.body.classList.add('dashboard-page');
    return;
  }

  let overlay = document.getElementById('mobileOverlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.className = 'mobile-overlay';
    overlay.id = 'mobileOverlay';
    overlay.onclick = closeDashSidebar;
    document.body.appendChild(overlay);
  }

  let sidebar = document.getElementById('dashSidebar');
  if (!sidebar) {
    sidebar = document.createElement('aside');
    sidebar.className = 'dash-sidebar';
    sidebar.id = 'dashSidebar';
    document.body.appendChild(sidebar);
  }

  if (user) {
    sidebar.innerHTML = `
      <nav class="sidebar-nav">
        <a class="sidebar-item" href="index.html">
          <span class="s-icon">🏠</span> Home
        </a>
        <a class="sidebar-item" href="search.html">
          <span class="s-icon">🔍</span> Search Jobs
        </a>
        <a class="sidebar-item" href="latest.html" style="color:#b95000">
          <span class="s-icon">⭐</span> Latest Jobs
        </a>
        <a class="sidebar-item" href="ats.html">
          <span class="s-icon">📊</span> ATS Score
        </a>
        <a class="sidebar-item" href="profile.html?panel=resume">
          <span class="s-icon">📄</span> Resume Builder
        </a>
        <a class="sidebar-item" href="cover-letter.html">
          <span class="s-icon">💌</span> Cover Letter
        </a>

        <a class="sidebar-item" href="profile.html?panel=dashboard">
          <span class="s-icon">📊</span> Dashboard Overview
        </a>
        <a class="sidebar-item" href="profile.html?panel=profile">
          <span class="s-icon">👤</span> My Profile
        </a>
        <a class="sidebar-item" href="profile.html?panel=applications">
          <span class="s-icon">💼</span> Applications
        </a>
        <a class="sidebar-item" href="profile.html?panel=saved">
          <span class="s-icon">❤️</span> Saved Jobs
        </a>
        <a class="sidebar-item" href="profile.html?panel=coach">
          <span class="s-icon">🤖</span> AI Career Coach
        </a>

        <a class="sidebar-item" href="profile.html?panel=interviews">
          <span class="s-icon">📅</span> Interviews
        </a>
        <a class="sidebar-item" href="profile.html?panel=messages">
          <span class="s-icon">💬</span> Messages
        </a>

        <a class="sidebar-item" href="profile.html?panel=learning">
          <span class="s-icon">📚</span> Learning Hub
        </a>
        <a class="sidebar-item" href="profile.html?panel=assessments">
          <span class="s-icon">🏆</span> Skill Assessments
        </a>

        <a class="sidebar-item" href="blog.html">
          <span class="s-icon">📰</span> Blog
        </a>

        <a class="sidebar-item" href="profile.html?panel=settings">
          <span class="s-icon">⚙️</span> Settings
        </a>
        <div class="sidebar-item" style="color: var(--red); cursor: pointer;" onclick="doLogout()">
          <span class="s-icon">🚪</span> Logout
        </div>
        
        <div class="sidebar-item mobile-only-close" style="color: var(--g1); margin-top: 0.5rem;" onclick="toggleGlobalDarkMode()">
          <span class="s-icon">🌓</span> Toggle Theme
        </div>
      </nav>
      <div class="sidebar-footer">
        <div class="sidebar-user-card">
          <div class="sidebar-user-avatar" id="sidebarAvatar">${user.name ? user.name.charAt(0).toUpperCase() : 'U'}</div>
          <div class="sidebar-user-info">
            <div class="sidebar-user-name" id="sidebarUserName">${user.name || 'User'}</div>
            <div class="sidebar-user-plan" id="sidebarUserPlan">${user.plan === 'premium' ? 'Premium Pro' : 'Free Plan'}</div>
          </div>
        </div>
      </div>
    `;
  } else {
    sidebar.innerHTML = `
      <nav class="sidebar-nav">
        <a class="sidebar-item" href="index.html">
          <span class="s-icon">🏠</span> Home
        </a>
        <a class="sidebar-item" href="search.html">
          <span class="s-icon">🔍</span> Search Jobs
        </a>
        <a class="sidebar-item" href="latest.html" style="color:#b95000">
          <span class="s-icon">⭐</span> Latest Jobs
        </a>
        <a class="sidebar-item" href="ats.html">
          <span class="s-icon">📊</span> ATS Check
        </a>
        <a class="sidebar-item" href="resume.html">
          <span class="s-icon">✏️</span> Resume AI
        </a>
        <a class="sidebar-item" href="tips.html">
          <span class="s-icon">💡</span> Career Tips
        </a>
        <a class="sidebar-item" href="cover-letter.html">
          <span class="s-icon">💌</span> Cover Letter
        </a>
        <a class="sidebar-item" href="blog.html">
          <span class="s-icon">📰</span> Blog
        </a>
        
        <div class="sidebar-divider"></div>
        <a class="sidebar-item auth-guest" href="login.html">
          <span class="s-icon">🔑</span> Login
        </a>
        <a class="sidebar-item auth-guest" href="signup.html">
          <span class="s-icon">📝</span> Sign Up
        </a>
        
        <div class="sidebar-item mobile-only-close" style="color: var(--g1); margin-top: 0.5rem;" onclick="toggleGlobalDarkMode()">
          <span class="s-icon">🌓</span> Toggle Theme
        </div>
      </nav>
    `;
  }
}

function showAuth(user) {
  const hideGuest = user ? 'none' : '';
  const showUser = user ? '' : 'none';
  document.querySelectorAll('.auth-guest').forEach(e => { e.style.display = hideGuest; });
  document.querySelectorAll('.auth-user').forEach(e => { e.style.display = showUser; });
  document.querySelectorAll('.auth-admin').forEach(e => {
    e.style.display = (user && user.role === 'admin') ? '' : 'none';
  });
  document.querySelectorAll('a.dnl[href="login.html"], a.dnl[href="signup.html"], a.snl[href="login.html"], a.snl[href="signup.html"]').forEach(e => {
    e.style.display = hideGuest;
  });

  mountUnifiedSidebar(user);

  if (user) {
    const premium = user.isPremium === true || isPremiumPlan(user.plan);
    window.userPlan = premium ? 'premium' : 'free';

    // Cache profile skills for personalized job matching
    if (user.profile && user.profile.skills && user.profile.skills.length > 0) {
      localStorage.setItem('jobsync_profile_skills', JSON.stringify(user.profile.skills));
    }
    if (user.profile && user.profile.latestResumeRole) {
      localStorage.setItem('jobsync_resume_role', user.profile.latestResumeRole);
    }

    const profName = document.getElementById('prof-name');
    const profEmail = document.getElementById('prof-email');
    const profAvatar = document.getElementById('prof-avatar');
    const profRoleBadge = document.getElementById('prof-role-badge');
    if (profName) profName.textContent = user.name;
    if (profEmail) profEmail.textContent = user.email;
    if (profAvatar) profAvatar.textContent = user.name.charAt(0).toUpperCase();
    if (profRoleBadge) {
      const planLabel = user.plan && user.plan !== 'free' ? user.plan.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : '';
      const label = user.role === 'admin' ? 'Admin' : (premium ? (planLabel || 'Premium Pro') : 'Free Plan');
      profRoleBadge.textContent = label;
      profRoleBadge.style.background = user.role === 'admin'
        ? 'rgba(251,191,36,0.1)'
        : (premium ? 'rgba(251,191,36,0.1)' : 'rgba(255,255,255,0.06)');
      profRoleBadge.style.color = user.role === 'admin' || premium ? '#fbbf24' : 'var(--g1)';
    }
    if (user.stats) {
      const statJobs = document.getElementById('prof-stat-jobs');
      const statAts = document.getElementById('prof-stat-ats');
      const statRes = document.getElementById('prof-stat-res');
      if (statJobs) statJobs.textContent = user.stats.savedJobs || 0;
      if (statAts) statAts.textContent = user.stats.atsChecks || 0;
      if (statRes) statRes.textContent = user.stats.resumesBuilt || 0;
    }
    const planStatus = document.getElementById('prof-plan-status');
    const upgradeBtn = document.getElementById('prof-upgrade-btn');
    if (planStatus) {
      const sub = user.subscription || {};
      if (premium) {
        const end = sub.endDate ? new Date(sub.endDate).toLocaleDateString() : '—';
        planStatus.textContent = `Premium active${sub.planId ? ' (' + sub.planId.replace(/_/g, ' ') + ')' : ''}. Renews or expires: ${end}.`;
      } else {
        planStatus.textContent = 'You are on the free plan. Upgrade for unlimited resume builds, full ATS reports, and more.';
      }
    }
    if (upgradeBtn) upgradeBtn.style.display = premium ? 'none' : '';
    updateGoProNav(premium);
    const usageCard = document.getElementById('prof-usage-card');
    const usageText = document.getElementById('prof-usage-text');
    if (usageCard && usageText && user.usage) {
      usageCard.style.display = 'block';
      const u = user.usage;
      usageText.textContent = premium
        ? 'Unlimited access on your Premium plan.'
        : `ATS checks today: ${u.atsChecksToday || 0}/5 · Resume gens: ${u.resumeGenerationsToday || 0} · Downloads: ${u.resumeDownloadsThisMonth || 0} · Tips: ${u.recommendationsToday || 0}`;
    }

    // Inject seeker notifications bell
    setTimeout(() => {
      injectSeekerNotificationBell(user);
    }, 100);
  } else {
    window.userPlan = 'free';
    updateGoProNav(false);

    // Remove bell if guest
    const bell = document.getElementById('nav-notification-bell');
    if (bell) bell.remove();
  }
}

function showOtpModal(email, simulatedOtp, verifyEndpoint) {
  const existing = document.getElementById('otp-modal-overlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'otp-modal-overlay';
  overlay.className = 'modal-overlay on';
  overlay.innerHTML = `
    <div class="upgrade-modal" style="max-width: 400px; text-align: center; border-top: 4px solid var(--acc);">
      <button class="modal-close" onclick="document.getElementById('otp-modal-overlay').remove()">✕</button>
      <div style="font-size: 2.5rem; margin-bottom: 1rem;">🔒</div>
      <div class="upgrade-title" style="color: #fff; font-family: 'Inter', sans-serif;">Security Verification</div>
      <div class="upgrade-subtitle" style="margin-bottom: 1rem; color: #94a3b8; font-family: 'Inter', sans-serif;">Enter the 6-digit OTP code sent to your email.</div>
      
      <div style="margin: 1rem 0; padding: 0.8rem; background: rgba(251, 191, 36, 0.1); border: 1px dashed rgba(251, 191, 36, 0.3); border-radius: 8px; font-size: 0.82rem; color: #fbbf24; font-family: 'Inter', sans-serif;">
        🔑 <strong>Simulated OTP Code:</strong> <span id="otp-simulated-code" style="font-weight: 700; letter-spacing: 1px; font-size: 1.1rem;">${simulatedOtp}</span>
      </div>

      <div class="fgroup">
        <input type="text" id="otp-input-code" class="finput" placeholder="• • • • • •" maxlength="6" style="text-align: center; font-size: 1.5rem; font-weight: 700; letter-spacing: 4px; max-width: 250px; margin: 0 auto; display: block; border-color: var(--bd); background: var(--bg); color: #fff;">
      </div>

      <button id="otp-verify-btn" class="btn" style="margin-top: 1rem; width: 100%;">Verify & Sign In</button>
      <div style="font-size: 0.72rem; color: var(--g3); margin-top: 1rem; font-family: 'Inter', sans-serif;">Expires in <span id="otp-timer">05:00</span></div>
    </div>
  `;
  document.body.appendChild(overlay);

  const input = document.getElementById('otp-input-code');
  input.focus();

  let timeLeft = 300;
  const timerSpan = document.getElementById('otp-timer');
  const timerInterval = setInterval(() => {
    timeLeft--;
    const m = Math.floor(timeLeft / 60).toString().padStart(2, '0');
    const s = (timeLeft % 60).toString().padStart(2, '0');
    timerSpan.textContent = `${m}:${s}`;
    if (timeLeft <= 0) {
      clearInterval(timerInterval);
      overlay.remove();
      alert('OTP expired. Please try again.');
    }
  }, 1000);

  const verifyBtn = document.getElementById('otp-verify-btn');

  const performVerify = async () => {
    const code = input.value.trim();
    if (code.length !== 6) {
      alert('Please enter a 6-digit OTP code.');
      return;
    }
    verifyBtn.disabled = true;
    verifyBtn.textContent = 'Verifying...';
    try {
      const verifyRes = await fetchAPI(verifyEndpoint, {
        method: 'POST',
        body: JSON.stringify({ email, otp: code })
      });
      const verifyData = await verifyRes.json();
      if (verifyRes.ok && verifyData.token) {
        clearInterval(timerInterval);
        overlay.remove();
        await completeAuthLogin(verifyData);
      } else {
        verifyBtn.disabled = false;
        verifyBtn.textContent = 'Verify & Sign In';
        alert(verifyData.error || 'Verification failed');
      }
    } catch (err) {
      verifyBtn.disabled = false;
      verifyBtn.textContent = 'Verify & Sign In';
      alert(err.message || 'OTP verification failed.');
    }
  };

  verifyBtn.addEventListener('click', performVerify);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') performVerify();
  });
}

async function doLogin() {
  const email = document.getElementById('log-email')?.value?.trim();
  const password = document.getElementById('log-pwd')?.value;
  const btn = document.querySelector('#page-login .btn');
  if (!email || !password) { alert('Please enter email and password'); return; }
  if (btn) { btn.disabled = true; btn.textContent = 'Logging in…'; }
  try {
    const res = await fetchAPI('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (res.ok) {
      if (data.mfaRequired) {
        showOtpModal(email, data.otp, '/api/auth/verify-otp');
        return;
      }
      if (data.token) {
        await completeAuthLogin(data);
        return;
      }
    }
    alert(data.error || 'Login failed');
  } catch (e) {
    alert(handleApiAuthError(e) || 'Could not reach server. Start with: npm start');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Login →'; }
  }
}

async function doSignup() {
  const name = document.getElementById('reg-name')?.value?.trim();
  const email = document.getElementById('reg-email')?.value?.trim();
  const password = document.getElementById('reg-pwd')?.value;
  const btn = document.querySelector('#page-signup .btn');
  if (!name || !email || !password) { alert('Please fill in all fields'); return; }
  if (btn) { btn.disabled = true; btn.textContent = 'Creating account…'; }
  try {
    const res = await fetchAPI('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ name, email, password })
    });
    const data = await res.json();
    if (res.ok) {
      if (data.mfaRequired) {
        showOtpModal(email, data.otp, '/api/auth/verify-signup-otp');
        return;
      }
      if (data.token) {
        await completeAuthLogin(data);
        return;
      }
    }
    alert(data.error || 'Sign up failed');
  } catch (e) {
    alert(handleApiAuthError(e) || 'Could not reach server. Start with: npm start');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Sign Up →'; }
  }
}



async function initGoogleIdentity() {
  const page = currentPageName();
  if (!['login.html', 'signup.html'].includes(page)) return;

  try {
    const res = await fetch('/api/auth/google/config');
    const config = await res.json();
    if (!config.enabled) return;

    if (!window.google) {
      await new Promise((resolve) => {
        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.defer = true;
        script.onload = resolve;
        document.head.appendChild(script);
      });
    }

    let btnContainer = document.getElementById('google-signin-btn');
    if (!btnContainer) {
      const card = document.querySelector('.auth-card');
      if (card) {
        btnContainer = document.createElement('div');
        btnContainer.id = 'google-signin-btn';
        btnContainer.style.margin = '1rem 0';
        btnContainer.style.display = 'flex';
        btnContainer.style.justify = 'center';

        const simBtn = card.querySelector('button[onclick="doGoogleLoginSim()"]');
        if (simBtn) {
          simBtn.before(btnContainer);
        } else {
          card.appendChild(btnContainer);
        }
      }
    }

    if (btnContainer && window.google) {
      window.google.accounts.id.initialize({
        client_id: config.clientId,
        callback: async (response) => {
          try {
            const authRes = await fetchAPI('/api/auth/google', {
              method: 'POST',
              body: JSON.stringify({ credential: response.credential })
            });
            const data = await authRes.json();
            if (authRes.ok) {
              if (data.mfaRequired) {
                showOtpModal(data.email, data.otp, '/api/auth/verify-otp');
              } else if (data.token) {
                await completeAuthLogin(data);
              }
            } else {
              alert(data.error || 'Google Login failed');
            }
          } catch (e) {
            alert('Google Login failed to authenticate with backend.');
          }
        }
      });

      window.google.accounts.id.renderButton(
        btnContainer,
        { theme: 'outline', size: 'large', width: 320 }
      );
    }
  } catch (err) {
    console.error('Failed to initialize Google Sign-In:', err);
  }
}

function doLogout() {
  localStorage.removeItem('token');
  localStorage.removeItem('token_sim_plan');
  showAuth(null);
  window.location.href = 'index.html';
}

function initAuthRouting() {
  const page = currentPageName();

  if (AUTH_PAGES.includes(page) && getToken()) {
    window.location.replace(getAuthRedirect('profile.html'));
    return;
  }

  if (PROTECTED_PAGES.includes(page) && !getToken()) {
    window.location.replace(loginUrl(page));
    return;
  }

  const sTitle = document.getElementById('s-title');
  const sLoc = document.getElementById('s-loc');
  if (sTitle) sTitle.addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(); });
  if (sLoc) sLoc.addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(); });

  const logPwd = document.getElementById('log-pwd');
  if (logPwd) logPwd.addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
  const regPwd = document.getElementById('reg-pwd');
  if (regPwd) regPwd.addEventListener('keydown', e => { if (e.key === 'Enter') doSignup(); });

  document.querySelectorAll('[data-auth-link]').forEach(el => {
    const target = el.getAttribute('data-auth-link');
    el.addEventListener('click', e => {
      e.preventDefault();
      window.location.href = target + window.location.search;
    });
  });
}

function sortBlogsLatestFirst(blogs) {
  return [...(blogs || [])].sort((a, b) => {
    const ta = new Date(a.date || a.createdAt || 0).getTime();
    const tb = new Date(b.date || b.createdAt || 0).getTime();
    return tb - ta;
  });
}

async function loadBlogs() {
  const grid = document.getElementById('blog-grid');
  if (!grid) return;
  try {
    const res = await fetch('/api/blogs');
    const blogs = sortBlogsLatestFirst(await res.json());
    window.allBlogs = blogs;
    blogs.forEach(b => {
      if (typeof window.buildArticleSeo === 'function') {
        b._seo = window.buildArticleSeo(b);
      }
    });
    grid.innerHTML = blogs.map(b => `
      <div class="hcard blog-fw-card" onclick="viewBlog('${b.id}')" style="display:flex;padding:0;overflow:hidden;cursor:pointer;">
        ${b.image ? `<img src="${b.image}" alt="Blog Cover" class="blog-fw-img">` : `<div class="blog-fw-img" style="background:var(--s2);display:flex;align-items:center;justify-content:center;color:var(--g3);">No Image</div>`}
        <div style="padding:2.5rem;display:flex;flex-direction:column;justify-content:center;flex:1;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
            <div class="hcard-num" style="margin:0;">${new Date(b.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</div>
            <div style="color:var(--g2);font-size:.85rem;font-weight:500;">By ${b.author || 'JobSyncAI'}</div>
          </div>
          <div class="hcard-title" style="font-size:1.6rem;margin-bottom:1rem;line-height:1.2;">${b.title}</div>
          <div class="hcard-desc" style="font-size:1rem;color:var(--g1);margin-bottom:1.5rem;max-width:100%;">${b.desc.slice(0, 180)}${b.desc.length > 180 ? '...' : ''}</div>
          ${b.tags ? `<div class="jc-skills" style="margin-top:auto;">${b.tags.split(',').map(t => `<span class="jc-sk">${t.trim()}</span>`).join('')}</div>` : ''}
        </div>
      </div>
    `).join('');
  } catch (e) { console.error('Failed to load blogs'); }
}

function viewBlog(id) {
  window.location.href = 'article.html?id=' + encodeURIComponent(id);
}

function injectCoverLetterNav() {
  document.querySelectorAll('.dnav-links').forEach(nav => {
    if (nav.querySelector('a[href="cover-letter.html"]')) return;
    const blog = nav.querySelector('a[href="blog.html"]');
    if (blog) {
      const a = document.createElement('a');
      a.className = 'dnl';
      a.href = 'cover-letter.html';
      a.textContent = 'Cover Letter';
      blog.before(a);
    }
  });
  document.querySelectorAll('.sb-links').forEach(nav => {
    if (nav.querySelector('a[href="cover-letter.html"]')) return;
    const blog = nav.querySelector('a[href="blog.html"]');
    if (blog) {
      const a = document.createElement('a');
      a.className = 'snl';
      a.href = 'cover-letter.html';
      a.textContent = '💌 Cover Letter';
      blog.before(a);
    }
  });
}

function injectEmployerAdminNav() {
  document.querySelectorAll('.dnav-links').forEach(nav => {
    if (nav.querySelector('a[href="/employer/"]')) return;

    // Create Employer Link
    const empLink = document.createElement('a');
    empLink.className = 'dnl auth-guest';
    empLink.href = '/employer/';
    empLink.innerHTML = 'Post a job <span style="background:#22c55e;color:#fff;font-size:0.7rem;font-weight:700;padding:2px 6px;border-radius:4px;margin-left:4px;text-transform:uppercase;vertical-align:middle;">FREE</span>';
    nav.appendChild(empLink);
  });

  document.querySelectorAll('.sb-links').forEach(nav => {
    if (nav.querySelector('a[href="/employer/"]')) return;

    // Create Employer Link
    const empLink = document.createElement('a');
    empLink.className = 'snl auth-guest';
    empLink.href = '/employer/';
    empLink.innerHTML = '💼 Post a job <span style="background:#22c55e;color:#fff;font-size:0.7rem;font-weight:700;padding:2px 6px;border-radius:4px;margin-left:4px;text-transform:uppercase;vertical-align:middle;">FREE</span>';
    nav.appendChild(empLink);
  });
}

function restructureTopBarDropdown() {
  document.querySelectorAll('.dnav-links').forEach(nav => {
    // 1. Remove "Admin Panel" or "Admin" link
    const adminLink = nav.querySelector('a[href="/admin/"]') ||
      nav.querySelector('a[href="admin.html"]') ||
      nav.querySelector('.auth-admin') ||
      nav.querySelector('[onclick*="admin.html"]');
    if (adminLink) {
      adminLink.remove();
    }

    // 2. Locate target links to move into dropdown
    const atsLink = nav.querySelector('a[href="ats.html"]');
    const resumeLink = nav.querySelector('a[href="resume.html"]');
    const tipsLink = nav.querySelector('a[href="tips.html"]');
    const coverLink = nav.querySelector('a[href="cover-letter.html"]');

    if (atsLink || resumeLink || tipsLink || coverLink) {
      // Create Dropdown Container
      const dropdown = document.createElement('div');
      dropdown.className = 'dnav-dropdown';

      // Create Dropdown Button
      const dropbtn = document.createElement('a');
      dropbtn.className = 'dnl dnav-dropdown-btn';
      dropbtn.href = '#';
      dropbtn.innerHTML = 'AI Tools <span style="font-size: 0.65rem;">▼</span>';
      dropbtn.addEventListener('click', e => e.preventDefault());
      dropdown.appendChild(dropbtn);

      // Create Dropdown Content
      const dropcontent = document.createElement('div');
      dropcontent.className = 'dnav-dropdown-content';

      // Move existing links into dropdown and update labels
      if (atsLink) {
        atsLink.textContent = 'ATS Score';
        atsLink.className = '';
        dropcontent.appendChild(atsLink);
      }
      if (resumeLink) {
        resumeLink.textContent = 'Resume AI';
        resumeLink.className = '';
        dropcontent.appendChild(resumeLink);
      }
      if (tipsLink) {
        tipsLink.textContent = 'AI Coach';
        tipsLink.className = '';
        tipsLink.setAttribute('href', 'tips.html');
        dropcontent.appendChild(tipsLink);
      }
      if (coverLink) {
        coverLink.textContent = 'Cover Letter';
        coverLink.className = '';
        dropcontent.appendChild(coverLink);
      }

      dropdown.appendChild(dropcontent);

      // Insert Dropdown where the first of these links was
      const latestJobsLink = nav.querySelector('a[href="latest.html"]');
      if (latestJobsLink) {
        latestJobsLink.after(dropdown);
      } else {
        nav.appendChild(dropdown);
      }
    }
  });

  // Rename mobile sidebar "Tips" link
  document.querySelectorAll('.sb-links a[href="tips.html"]').forEach(link => {
    link.innerHTML = '💡 AI Coach';
    link.setAttribute('href', 'tips.html');
  });

  // Remove Admin Link from mobile sidebar
  document.querySelectorAll('.sb-links a[href="/admin/"], .sb-links a[href="admin.html"]').forEach(link => {
    link.remove();
  });
}

function restructureNavbarLayout() {
  document.querySelectorAll('.dnav').forEach(dnav => {
    const dnavLinks = dnav.querySelector('.dnav-links');
    if (!dnavLinks) return;

    const centerNav = document.createElement('div');
    centerNav.className = 'dnav-center';

    const rightNav = document.createElement('div');
    rightNav.className = 'dnav-right';

    const links = Array.from(dnavLinks.children);

    links.forEach(el => {
      const href = el.getAttribute('href') || '';
      const text = el.textContent.trim().toLowerCase();

      // 1. Remove "Sign Up"
      if (el.tagName === 'A' && (href === 'signup.html' || text === 'sign up')) {
        el.remove();
        return;
      }

      // 2. Rename "Employer Portal" to "Post a job FREE"
      if (el.tagName === 'A' && href.includes('/employer/')) {
        el.innerHTML = 'Post a job <span style="background:#22c55e;color:#fff;font-size:0.7rem;font-weight:700;padding:2px 6px;border-radius:4px;margin-left:4px;text-transform:uppercase;vertical-align:middle;">FREE</span>';
      }

      const isCenter = href === 'index.html' ||
        href === 'search.html' ||
        href === 'latest.html' ||
        href === 'blog.html' ||
        el.classList.contains('dnav-dropdown') ||
        text === 'home' ||
        text === 'search jobs' ||
        text.includes('latest jobs') ||
        text === 'blog';

      if (isCenter) {
        centerNav.appendChild(el);
      } else {
        rightNav.appendChild(el);
      }
    });

    dnavLinks.remove();
    dnav.appendChild(centerNav);
    dnav.appendChild(rightNav);
  });
}

function restructureMobileSidebarDropdown() {
  document.querySelectorAll('.sb-links').forEach(nav => {
    const atsLink = nav.querySelector('a[href="ats.html"]');
    const resumeLink = nav.querySelector('a[href="resume.html"]');
    const tipsLink = nav.querySelector('a[href="tips.html"]');
    const coverLink = nav.querySelector('a[href="cover-letter.html"]');

    if (atsLink || resumeLink || tipsLink || coverLink) {
      const dropdown = document.createElement('div');
      dropdown.style.width = '100%';

      const dropbtn = document.createElement('div');
      dropbtn.className = 'snl sb-dropdown-btn';
      dropbtn.style.cursor = 'pointer';
      dropbtn.innerHTML = '<span>🤖 AI Tools</span> <span class="arrow" style="font-size:0.75rem; transition:transform 0.2s;">▼</span>';

      const dropcontent = document.createElement('div');
      dropcontent.className = 'sb-dropdown-content';

      dropbtn.addEventListener('click', () => {
        const isOpen = dropcontent.classList.toggle('open');
        dropbtn.querySelector('.arrow').style.transform = isOpen ? 'rotate(180deg)' : 'rotate(0deg)';
      });

      if (atsLink) {
        atsLink.innerHTML = '📊 ATS Score';
        atsLink.className = 'snl';
        atsLink.addEventListener('click', closeSidebar);
        dropcontent.appendChild(atsLink);
      }
      if (resumeLink) {
        resumeLink.innerHTML = '✏️ Resume AI';
        resumeLink.className = 'snl';
        resumeLink.addEventListener('click', closeSidebar);
        dropcontent.appendChild(resumeLink);
      }
      if (tipsLink) {
        tipsLink.innerHTML = '💡 AI Coach';
        tipsLink.className = 'snl';
        tipsLink.setAttribute('href', 'tips.html');
        tipsLink.addEventListener('click', closeSidebar);
        dropcontent.appendChild(tipsLink);
      }
      if (coverLink) {
        coverLink.innerHTML = '💌 Cover Letter';
        coverLink.className = 'snl';
        coverLink.addEventListener('click', closeSidebar);
        dropcontent.appendChild(coverLink);
      }

      dropdown.appendChild(dropbtn);
      dropdown.appendChild(dropcontent);

      const latestJobsLink = nav.querySelector('a[href="latest.html"]');
      if (latestJobsLink) {
        latestJobsLink.after(dropdown);
      } else {
        nav.insertBefore(dropdown, nav.firstChild);
      }
    }

    // Ensure all links in the mobile sidebar close the sidebar when clicked
    nav.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', closeSidebar);
    });
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  initAuthRouting();
  initGoogleIdentity();
  injectCoverLetterNav();
  injectEmployerAdminNav();
  restructureTopBarDropdown();
  restructureNavbarLayout();
  restructureMobileSidebarDropdown();

  if (window.location.pathname.includes('search.html')) {
    const params = new URLSearchParams(window.location.search);
    const title = params.get('title');
    const loc = params.get('loc');
    if (title || loc) {
      const sTitle = document.getElementById('s-title');
      const sLoc = document.getElementById('s-loc');
      if (sTitle && title) sTitle.value = title;
      if (sLoc && loc) sLoc.value = loc;
      doSearch();
    }
  }

  if (window.location.pathname.includes('article.html')) {
    const id = new URLSearchParams(window.location.search).get('id');
    if (id) {
      try {
        let b = null;
        try {
          const one = await fetch('/api/blogs/' + encodeURIComponent(id));
          if (one.ok) {
            b = await one.json();
            if (typeof window.applyArticleSeo === 'function') window.applyArticleSeo(b);
          }
        } catch (e) { /* ignore */ }
        const res = await fetch('/api/blogs');
        const blogs = sortBlogsLatestFirst(await res.json());
        window.allBlogs = blogs;
        if (!b) b = blogs.find(x => x.id === id);
        if (b) {
          if (typeof window.applyArticleSeo === 'function') window.applyArticleSeo(b);
          const artTitle = document.getElementById('art-title');
          const artDesc = document.getElementById('art-desc');
          const artAuthor = document.getElementById('art-author');
          const artDate = document.getElementById('art-date');
          const imgEl = document.getElementById('art-img');
          const tagsEl = document.getElementById('art-tags');
          if (artTitle) artTitle.textContent = b.title;
          if (artDesc) artDesc.textContent = b.desc;
          if (artAuthor) artAuthor.textContent = 'By ' + (b.author || 'JobSyncAI');
          if (artDate) artDate.textContent = new Date(b.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
          if (imgEl) {
            if (b.image) { imgEl.src = b.image; imgEl.style.display = 'block'; }
            else { imgEl.style.display = 'none'; }
          }
          if (tagsEl) tagsEl.innerHTML = b.tags ? b.tags.split(',').map(t => `<span class="jc-sk">${t.trim()}</span>`).join('') : '';
        }
      } catch (e) { console.error('Error fetching blog', e); }
    }
  }
});

let allLatestJobs = [];

function saveUserInterestsFromSearch() {
  const title = document.getElementById('s-title')?.value?.trim() || '';
  const location = document.getElementById('s-loc')?.value?.trim() || '';
  const skills = document.getElementById('s-skills')?.value?.trim() || '';
  const industry = document.getElementById('s-ind')?.value?.trim() || '';
  if (!title && !location && !skills) return;
  localStorage.setItem('jobsync_interests', JSON.stringify({ title, location, skills, industry }));
}

function getInterestQueryString() {
  try {
    const i = JSON.parse(localStorage.getItem('jobsync_interests') || '{}');
    const qs = new URLSearchParams();
    if (i.title) qs.set('title', i.title);
    if (i.location) qs.set('location', i.location);

    // Merge manual interests with profile skills from resume
    let skills = i.skills ? i.skills.split(',').map(s => s.trim()) : [];
    try {
      const profileSkills = JSON.parse(localStorage.getItem('jobsync_profile_skills') || '[]');
      if (profileSkills.length > 0) {
        skills = [...new Set([...skills, ...profileSkills])];
      }
    } catch (e) { }
    if (skills.length > 0) qs.set('skills', skills.join(','));

    // Add resume target role as title hint if no manual title set
    if (!i.title) {
      const resumeRole = localStorage.getItem('jobsync_resume_role');
      if (resumeRole) qs.set('title', resumeRole);
    }

    return qs.toString();
  } catch (e) {
    return '';
  }
}

async function loadLatestJobs(filterTitle, filterLocation, filterType) {
  if (!document.getElementById('latest-jobs-grid')) return;

  // Show loader
  const loader = document.getElementById('latest-loader');
  const grid = document.getElementById('latest-jobs-grid');
  if (loader) loader.classList.add('on');
  if (grid) grid.innerHTML = '';

  try {
    if (getToken()) await checkAuth();
    const qs = new URLSearchParams();

    // Use filter bar values if provided, otherwise fall back to interests
    const title = filterTitle !== undefined ? filterTitle : (document.getElementById('lf-title')?.value?.trim() || '');
    const loc = filterLocation !== undefined ? filterLocation : (document.getElementById('lf-location')?.value?.trim() || '');
    const type = filterType !== undefined ? filterType : (document.getElementById('lf-type')?.value || '');

    if (title) qs.set('title', title);
    if (loc) qs.set('location', loc);
    if (type) qs.set('type', type);

    // Also include profile skills
    const interestQS = getInterestQueryString();
    if (interestQS) {
      const interestParams = new URLSearchParams(interestQS);
      if (!title && interestParams.has('title')) qs.set('title', interestParams.get('title'));
      if (interestParams.has('skills')) qs.set('skills', interestParams.get('skills'));
    }

    const url = '/api/latest-jobs' + (qs.toString() ? '?' + qs.toString() : '');
    const res = getToken() ? await fetchAPI(url) : await fetch(url);
    const data = await res.json();
    allLatestJobs = data.jobs || data;
    window._latestMeta = {
      localCount: data.localCount || 0,
      externalCount: data.externalCount || 0
    };
    renderLatestJobs();
  } catch (e) {
    console.error('Failed to load latest jobs', e);
    if (grid) grid.innerHTML = '<p style="color:var(--g2);padding:2rem 0;">Failed to load jobs. Please try again.</p>';
  } finally {
    if (loader) loader.classList.remove('on');
  }
}

function applyLatestFilters() {
  const title = document.getElementById('lf-title')?.value?.trim() || '';
  const location = document.getElementById('lf-location')?.value?.trim() || '';
  const type = document.getElementById('lf-type')?.value || '';
  loadLatestJobs(title, location, type);
}

// Enter key on filter inputs triggers search
document.addEventListener('DOMContentLoaded', () => {
  ['lf-title', 'lf-location'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('keydown', e => { if (e.key === 'Enter') applyLatestFilters(); });
  });
});

function formatJobSalary(sal) {
  if (!sal) return '';
  const s = String(sal).trim();
  if (/₹|lpa|\/mo|–|-|USD|EUR|GBP/i.test(s)) return s.startsWith('₹') ? s : (s.includes('USD') || s.includes('EUR') || s.includes('GBP') ? s : `₹${s}`);
  const n = parseFloat(s.replace(/,/g, ''));
  if (isNaN(n)) return `₹${s}`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)} LPA`;
  if (n >= 1000) return `₹${n.toLocaleString('en-IN')}/mo`;
  return `₹${n} LPA`;
}

function renderLatestJobs() {
  const el = document.getElementById('latest-jobs-grid');
  if (!el) return;

  // Apply source filter client-side
  const sourceFilter = document.getElementById('lf-source')?.value || '';
  let jobs = allLatestJobs;
  if (sourceFilter) {
    jobs = jobs.filter(j => j.source === sourceFilter);
  }

  // Show results summary
  const summaryEl = document.getElementById('latest-summary');
  if (summaryEl && jobs.length > 0) {
    summaryEl.innerHTML = `
      <div class="latest-summary-title">${jobs.length} jobs found</div>
      <div class="latest-summary-meta">${new Date().toLocaleTimeString()}</div>`;
    summaryEl.style.display = 'flex';
  }

  if (!jobs.length) {
    el.innerHTML = '<p style="color:var(--g2);padding:2rem 0;">No jobs found. Try different filters or check back later.</p>';
    return;
  }

  el.innerHTML = jobs.map((j, i) => {
    const isLocal = j.source === 'local';
    const applyLink = j.job_apply_link && j.job_apply_link !== '#' ? j.job_apply_link : '';
    const type = j.job_employment_type || 'Full-time';
    const sal = formatJobSalary(j.job_min_salary);
    const skills = (j.job_required_skills || []).slice(0, 5);
    const featured = j.featured ? `<span class="jc-tag" style="background:rgba(251,191,36,0.15);color:#fbbf24;">Featured</span>` : '';

    let formattedApplyLink = applyLink;
    if (formattedApplyLink && formattedApplyLink !== '#' && !/^https?:\/\//i.test(formattedApplyLink.trim())) {
      formattedApplyLink = 'https://' + formattedApplyLink.trim();
    }

    // Posted time
    const posted = j.posted ? `<span class="jc-tag">🕐 ${j.posted}</span>` : '';

    // Apply button: local → detail page, external → external link
    const applyBtn = isLocal
      ? `<a href="job.html?id=${j.id}" class="jc-btn pri">Apply Now →</a>`
      : (formattedApplyLink ? `<a href="${formattedApplyLink}" target="_blank" rel="noopener" class="jc-btn pri" onclick="if(getToken()) fetchAPI('/api/user/stats', { method: 'POST', body: JSON.stringify({ type: 'job' }) });">Apply Now →</a>` : '');

    // Match score
    const m = j.matchScore || 70;
    const sc = m >= 75 ? 'hi' : m >= 60 ? 'md' : 'lo';

    return `<div class="job-card latest-job-card" style="animation-delay:${i * 50}ms">
      <div class="jc-head">
        <div class="jc-left">
          <div class="jc-co"><div class="jc-av">${(j.employer_name || 'CO').slice(0, 2).toUpperCase()}</div><span class="jc-coname">${j.employer_name}</span></div>
          <div class="jc-title">${j.job_title}</div>
          <div class="jc-tags">
            <span class="jc-tag">📍 ${j.job_city || 'Remote'}</span>
            ${featured}
            <span class="jc-tag">${type}</span>
            ${sal ? `<span class="jc-tag">${sal}</span>` : ''}
            ${posted}
          </div>
          ${skills.length ? `<div class="jc-skills">${skills.map(s => `<span class="jc-sk">${s}</span>`).join('')}</div>` : ''}
          <div class="jc-btns">
            ${applyBtn}
          </div>
        </div>
        <div class="jc-right"><div class="jc-score ${sc}">${m}%</div></div>
      </div>
    </div>`;
  }).join('');
}

checkAuth();
loadBlogs();
loadLatestJobs();

// Seeker real-time notification client integration
let currentNotifications = [];

function injectSeekerNotificationBell(user) {
  const dnavLinks = document.querySelector('.dnav-links');
  if (!dnavLinks || document.getElementById('nav-notification-bell')) return;

  const bellWrapper = document.createElement('div');
  bellWrapper.id = 'nav-notification-bell';
  bellWrapper.style = 'position: relative; margin-left: 1rem; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; height: 100%; color: var(--w);';
  bellWrapper.innerHTML = `
     <span style="font-size: 1.2rem; transition: transform 0.2s ease;">🔔</span>
     <span id="nav-notification-count" style="display: none; position: absolute; top: -5px; right: -5px; background: #dc2626; color: #fff; font-size: 0.6rem; font-weight: 700; width: 14px; height: 14px; border-radius: 50%; display: flex; align-items: center; justify-content: center; animation: pulse 2s infinite;">0</span>
     <div id="nav-notification-dropdown" style="display: none; position: absolute; top: 100%; right: 0; width: 320px; background: #111827; border: 1px solid #374151; border-radius: 12px; box-shadow: 0 10px 25px rgba(0,0,0,0.3); overflow: hidden; z-index: 1000; margin-top: 8px;">
        <div style="padding: 0.75rem 1rem; background: #3b82f6; color: #fff; font-weight: 700; display: flex; justify-content: space-between; align-items: center; font-size: 0.8rem;">
           <span>Notifications</span>
           <span style="font-size: 0.7rem; cursor: pointer; text-decoration: underline;" onclick="markAllSeekerNotificationsAsRead(event)">Mark all read</span>
        </div>
        <div id="nav-notifications-list" style="max-height: 280px; overflow-y: auto; background: #0b0f19; display: flex; flex-direction: column;">
           <div style="padding: 1rem; text-align: center; color: #9ca3af; font-size: 0.75rem;">Loading notifications...</div>
        </div>
        <div style="padding: 0.5rem; border-top: 1px solid #374151; text-align: center; background: #111827;">
           <a href="notifications.html" style="font-size: 0.75rem; color: #3b82f6; font-weight: 600; text-decoration: none;">View All Notifications</a>
        </div>
     </div>
  `;

  dnavLinks.appendChild(bellWrapper);

  bellWrapper.addEventListener('click', (e) => {
    e.stopPropagation();
    const dropdown = document.getElementById('nav-notification-dropdown');
    if (dropdown) {
      dropdown.style.display = dropdown.style.display === 'none' ? 'block' : 'none';
      if (dropdown.style.display === 'block') {
        fetchNotifications();
      }
    }
  });

  document.addEventListener('click', () => {
    const dropdown = document.getElementById('nav-notification-dropdown');
    if (dropdown) dropdown.style.display = 'none';
  });

  fetchNotifications();

  const token = getToken();
  if (!window.socketInitialized && token) {
    const script = document.createElement('script');
    script.src = '/socket.io/socket.io.js';
    script.onload = () => {
      if (typeof io !== 'undefined') {
        const socket = io();
        socket.emit('register', user.id);
        socket.on('notification', (notif) => {
          showNotificationToast(notif);
          fetchNotifications();
          document.dispatchEvent(new CustomEvent('notification-received', { detail: notif }));
        });
        window.socketInitialized = true;
      }
    };
    document.head.appendChild(script);
  }
}

async function fetchNotifications() {
  const token = getToken();
  if (!token) return;

  try {
    const res = await fetch('/api/notifications', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (res.ok) {
      currentNotifications = await res.json();
      updateNotificationsUI();
    }
  } catch (e) {
    console.error(e);
  }
}

function updateNotificationsUI() {
  const countBadge = document.getElementById('nav-notification-count');
  const listContainer = document.getElementById('nav-notifications-list');
  if (!countBadge || !listContainer) return;

  const unread = currentNotifications.filter(n => !n.is_read);
  if (unread.length > 0) {
    countBadge.textContent = unread.length;
    countBadge.style.display = 'flex';
  } else {
    countBadge.style.display = 'none';
  }

  listContainer.innerHTML = '';
  if (currentNotifications.length === 0) {
    listContainer.innerHTML = '<div style="padding: 1rem; text-align: center; color: #9ca3af; font-size: 0.75rem;">No notifications yet</div>';
    return;
  }

  currentNotifications.slice(0, 5).forEach(n => {
    let icon = '🔔';
    if (n.category === 'Message') icon = '💬';
    if (n.category === 'Interview') icon = '🗓️';
    if (n.type === 'SUCCESS') icon = '✔️';

    const item = document.createElement('div');
    item.style = `padding: 0.75rem; border-bottom: 1px solid #374151; font-size: 0.75rem; display: flex; gap: 0.5rem; align-items: flex-start; cursor: pointer; transition: background 0.2s; ${n.is_read ? '' : 'background: rgba(59, 130, 246, 0.05);'}`;
    item.innerHTML = `
      <div style="font-size: 1rem;">${icon}</div>
      <div style="flex: 1;">
         <div style="font-weight: 700; color: #fff; margin-bottom: 0.15rem;">${n.title}</div>
         <div style="color: #9ca3af; line-height: 1.3;">${n.message}</div>
         <div style="font-size: 0.65rem; color: #6b7280; margin-top: 0.25rem;">${new Date(n.created_at).toLocaleTimeString()}</div>
      </div>
    `;
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      markSeekerNotificationRead(n.id);
    });
    listContainer.appendChild(item);
  });
}

async function markSeekerNotificationRead(id) {
  const token = getToken();
  try {
    const res = await fetch('/api/notifications/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ id })
    });
    if (res.ok) {
      fetchNotifications();
    }
  } catch (e) {
    console.error(e);
  }
}

async function markAllSeekerNotificationsAsRead(e) {
  if (e) e.stopPropagation();
  const token = getToken();
  try {
    const res = await fetch('/api/notifications/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ id: 'all' })
    });
    if (res.ok) {
      fetchNotifications();
    }
  } catch (e) {
    console.error(e);
  }
}

function showNotificationToast(notif) {
  const existing = document.getElementById('notification-toast-container');
  let container = existing;
  if (!container) {
    container = document.createElement('div');
    container.id = 'notification-toast-container';
    container.style = 'position: fixed; bottom: 20px; right: 20px; z-index: 10000; display: flex; flex-direction: column; gap: 0.5rem; pointer-events: none;';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.style = 'pointer-events: auto; background: #1e293b; border-left: 4px solid #3b82f6; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.3); padding: 0.75rem 1.25rem; display: flex; align-items: center; gap: 0.75rem; color: #fff; width: 280px; transform: translateX(320px); transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275); margin-top: 0.5rem; font-family: "Inter", sans-serif;';

  if (notif.type === 'SUCCESS') toast.style.borderLeftColor = '#10b981';
  if (notif.type === 'WARNING') toast.style.borderLeftColor = '#f59e0b';
  if (notif.type === 'ERROR') toast.style.borderLeftColor = '#ef4444';

  toast.innerHTML = `
    <div style="font-size: 1.25rem;">🔔</div>
    <div style="flex:1;">
       <div style="font-weight: 700; font-size: 0.85rem; margin-bottom: 0.15rem;">${notif.title}</div>
       <div style="font-size: 0.75rem; color: #9ca3af; line-height: 1.3;">${notif.message}</div>
    </div>
    <button style="background: none; border: none; color: #9ca3af; cursor: pointer; font-size: 0.85rem;" onclick="this.parentElement.remove()">✕</button>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.transform = 'translateX(0)';
  }, 50);

  setTimeout(() => {
    toast.style.transform = 'translateX(320px)';
    setTimeout(() => {
      toast.remove();
    }, 300);
  }, 5000);
}