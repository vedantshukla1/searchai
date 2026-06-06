/**
 * Shared site footer — one source for all public & app pages.
 */
(function () {
  const year = new Date().getFullYear();

  const html = `
  <div class="footer-container">
    <div class="footer-brand">
      <h4>JobSync<em>AI</em></h4>
      <p>Connecting elite professionals with top recruiting companies globally.</p>
    </div>
    <div class="footer-column">
      <h5>Product</h5>
      <ul class="footer-links">
        <li><a href="search.html">Job Search</a></li>
        <li><a href="ats.html">ATS Score</a></li>
        <li><a href="resume.html">Resume Builder</a></li>
        <li><a href="services.html">Our Services</a></li>
      </ul>
    </div>
    <div class="footer-column">
      <h5>Resources</h5>
      <ul class="footer-links">
        <li><a href="blog.html">Blog Articles</a></li>
        <li><a href="tips.html">Career Advice</a></li>
        <li><a href="cover-letter.html">Cover Letters</a></li>
      </ul>
    </div>
    <div class="footer-column">
      <h5>Company</h5>
      <ul class="footer-links">
        <li><a href="about.html">About Us</a></li>
        <li><a href="pricing.html">Pricing Plans</a></li>
        <li><a href="contact.html">Contact Us</a></li>
        <li><a href="faq.html">FAQ</a></li>
        <li><a href="sitemap.html">Sitemap</a></li>
      </ul>
    </div>
    <div class="footer-column">
      <h5>Legal</h5>
      <ul class="footer-links">
        <li><a href="privacy-policy.html">Privacy Policy</a></li>
        <li><a href="terms-of-service.html">Terms of Service</a></li>
      </ul>
    </div>
  </div>
  <div class="footer-bottom">
    <div>© ${year} JobSyncAI. All rights reserved.</div>
    <div style="display:flex; gap:1.5rem;">
      <a href="#" style="color:inherit; text-decoration:none;">Twitter</a>
      <a href="#" style="color:inherit; text-decoration:none;">LinkedIn</a>
    </div>
  </div>
  `;

  function mountFooter() {
    let el = document.getElementById('site-footer');
    if (!el) {
      el = document.createElement('footer');
      el.id = 'site-footer';
      el.className = 'site-footer';
      el.setAttribute('role', 'contentinfo');
      document.body.appendChild(el);
    }
    el.innerHTML = html;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountFooter);
  } else {
    mountFooter();
  }
})();
