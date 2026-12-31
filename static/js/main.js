/**
 * OpenNHP Website - Main JavaScript
 * Dark Forest Theme Interactions
 */

// To God be the glory
console.log('%c✝ To God be the glory ✝', 'color: #FFD700; font-size: 16px; font-weight: bold;');
console.log('%c"The name of the LORD is a strong tower; the righteous run to it and are safe." — Proverbs 18:10', 'color: #888; font-style: italic;');

// ============================================
// Navigation
// ============================================
const nav = document.getElementById('nav');
const navToggle = document.getElementById('navToggle');
const navMenu = document.getElementById('navMenu');

// Scroll effect for navigation
let lastScroll = 0;

window.addEventListener('scroll', () => {
  const currentScroll = window.pageYOffset;
  
  if (currentScroll > 50) {
    nav.classList.add('nav--scrolled');
  } else {
    nav.classList.remove('nav--scrolled');
  }
  
  lastScroll = currentScroll;
});

// Mobile menu toggle
if (navToggle) {
  navToggle.addEventListener('click', () => {
    navMenu.classList.toggle('nav__menu--open');
    navToggle.classList.toggle('nav__toggle--active');
  });
}

// Close menu when clicking a link
document.querySelectorAll('.nav__link').forEach(link => {
  link.addEventListener('click', () => {
    navMenu.classList.remove('nav__menu--open');
    navToggle.classList.remove('nav__toggle--active');
  });
});

// ============================================
// Particle Background
// ============================================
function createParticles() {
  const container = document.getElementById('particles');
  if (!container) return;
  
  const particleCount = 30;
  
  for (let i = 0; i < particleCount; i++) {
    const particle = document.createElement('div');
    particle.className = 'particle';
    
    // Random properties
    const size = Math.random() * 4 + 2;
    const left = Math.random() * 100;
    const delay = Math.random() * 20;
    const duration = Math.random() * 20 + 15;
    const opacity = Math.random() * 0.3 + 0.1;
    
    particle.style.cssText = `
      width: ${size}px;
      height: ${size}px;
      left: ${left}%;
      animation-delay: ${delay}s;
      animation-duration: ${duration}s;
      opacity: ${opacity};
    `;
    
    container.appendChild(particle);
  }
}

// Initialize particles
createParticles();

// ============================================
// Smooth Scroll for Anchor Links
// ============================================
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
  anchor.addEventListener('click', function (e) {
    e.preventDefault();
    const target = document.querySelector(this.getAttribute('href'));
    if (target) {
      target.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });
    }
  });
});

// ============================================
// Intersection Observer for Animations
// ============================================
const observerOptions = {
  root: null,
  rootMargin: '0px',
  threshold: 0.1
};

const fadeInObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('fade-in--visible');
      fadeInObserver.unobserve(entry.target);
    }
  });
}, observerOptions);

// Observe all cards and sections
document.querySelectorAll('.card, .ecosystem-card, .paper, .timeline__item, .spec-table').forEach(el => {
  el.style.opacity = '0';
  el.style.transform = 'translateY(20px)';
  el.style.transition = 'opacity 0.6s ease, transform 0.6s ease';
  
  fadeInObserver.observe(el);
});

// Add visible class styles
const style = document.createElement('style');
style.textContent = `
  .fade-in--visible {
    opacity: 1 !important;
    transform: translateY(0) !important;
  }
`;
document.head.appendChild(style);

// ============================================
// Active Navigation Link
// ============================================
function setActiveNavLink() {
  const currentPath = window.location.pathname;
  const navLinks = document.querySelectorAll('.nav__link');
  
  navLinks.forEach(link => {
    const href = link.getAttribute('href');
    if (href && currentPath.endsWith(href)) {
      link.classList.add('nav__link--active');
    } else if (currentPath === '/' && href === 'index.html') {
      link.classList.add('nav__link--active');
    }
  });
}

setActiveNavLink();

// ============================================
// Stats Counter Animation
// ============================================
function animateCounter(el, target, suffix = '') {
  const duration = 2000;
  const start = 0;
  const increment = target / (duration / 16);
  let current = start;
  
  const timer = setInterval(() => {
    current += increment;
    if (current >= target) {
      current = target;
      clearInterval(timer);
    }
    
    if (target >= 1000) {
      el.textContent = (current / 1000).toFixed(1) + 'k+';
    } else {
      el.textContent = Math.floor(current) + suffix;
    }
  }, 16);
}

// Observe stats for animation
const statsObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      const statValue = entry.target;
      const text = statValue.textContent;
      
      if (text.includes('k+') && !statValue.dataset.githubStat) {
        const num = parseFloat(text.replace(',', '.')) * 1000;
        animateCounter(statValue, num);
      }
      
      statsObserver.unobserve(entry.target);
    }
  });
}, { threshold: 0.5 });

document.querySelectorAll('.hero__stat-value').forEach(stat => {
  statsObserver.observe(stat);
});

// Live attack stats from stats.opennhp.org.
// totalnumber.js declares NHP_TOTAL_ATTACK_BLOCKED, NHP_TOTAL_ATTACK_SOURCE_IPS
// and NHP_TOTAL_ATTACK_REGIONS; if it fails to load, the static fallback
// text in the markup stays.
(function () {
  const els = document.querySelectorAll('[data-live-attacks], [data-live-stat]');
  if (!els.length) return;

  const read = (name) => {
    try {
      switch (name) {
        case 'ips': return NHP_TOTAL_ATTACK_SOURCE_IPS; // eslint-disable-line no-undef
        case 'regions': return NHP_TOTAL_ATTACK_REGIONS; // eslint-disable-line no-undef
        default: return NHP_TOTAL_ATTACK_BLOCKED; // eslint-disable-line no-undef
      }
    } catch (e) {
      return undefined;
    }
  };

  const script = document.createElement('script');
  script.src = 'https://stats.opennhp.org/totalnumber.js';
  script.async = true;
  script.onload = () => {
    const fmt = new Intl.NumberFormat(document.documentElement.lang || 'en');
    const duration = 2000;
    els.forEach((el) => {
      const total = read(el.dataset.liveStat || 'blocked');
      if (!Number.isFinite(total) || total <= 0) return;
      const startTime = performance.now();
      const step = (now) => {
        const t = Math.min((now - startTime) / duration, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        el.textContent = fmt.format(Math.round(total * eased));
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  };
  document.head.appendChild(script);
})();

// ============================================
// Copy Code Functionality
// ============================================
function setupCodeCopy() {
  document.querySelectorAll('pre code').forEach(block => {
    const pre = block.parentNode;
    const wrapper = document.createElement('div');
    wrapper.style.position = 'relative';
    pre.parentNode.insertBefore(wrapper, pre);
    wrapper.appendChild(pre);
    
    const copyBtn = document.createElement('button');
    copyBtn.className = 'btn btn--sm';
    copyBtn.style.cssText = 'position: absolute; top: 8px; right: 8px; opacity: 0; transition: opacity 0.2s;';
    copyBtn.textContent = 'Copy';
    
    wrapper.appendChild(copyBtn);
    
    wrapper.addEventListener('mouseenter', () => copyBtn.style.opacity = '1');
    wrapper.addEventListener('mouseleave', () => copyBtn.style.opacity = '0');
    
    copyBtn.addEventListener('click', async () => {
      await navigator.clipboard.writeText(block.textContent);
      copyBtn.textContent = 'Copied!';
      setTimeout(() => copyBtn.textContent = 'Copy', 2000);
    });
  });
}

setupCodeCopy();

// ============================================
// Keyboard Navigation
// ============================================
document.addEventListener('keydown', (e) => {
  // ESC to close mobile menu
  if (e.key === 'Escape' && navMenu.classList.contains('nav__menu--open')) {
    navMenu.classList.remove('nav__menu--open');
    navToggle.classList.remove('nav__toggle--active');
  }
});

// ============================================
// Prefers Reduced Motion
// ============================================
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

if (prefersReducedMotion.matches) {
  // Disable animations for users who prefer reduced motion
  document.documentElement.style.setProperty('--transition-fast', '0ms');
  document.documentElement.style.setProperty('--transition-base', '0ms');
  document.documentElement.style.setProperty('--transition-slow', '0ms');
  
  // Remove particles
  const particles = document.getElementById('particles');
  if (particles) particles.style.display = 'none';
}

// ============================================
// GitHub Stars Counter
// ============================================
// Updates the nav star badge and any [data-github-stat="stars|forks"]
// stats (homepage hero, open source page) from the live GitHub API. All of
// them round down (13,951 -> "13.9k") so the hero's "+" is always true and
// the nav badge never disagrees with it; the markup keeps a static fallback.
async function fetchGitHubStars() {
  const starsEl = document.getElementById('github-stars');
  const statEls = document.querySelectorAll('[data-github-stat]');
  if (!starsEl && !statEls.length) return;

  try {
    const response = await fetch('https://api.github.com/repos/OpenNHP/opennhp');
    const data = await response.json();
    const stars = data.stargazers_count;

    const fmt = new Intl.NumberFormat(document.documentElement.lang || 'en', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    const formatK = (n) => fmt.format(Math.floor(n / 100) / 10) + 'k';

    if (starsEl && stars) {
      starsEl.textContent = '⭐ ' + (stars >= 1000 ? formatK(stars) : stars);
    }

    const values = { stars, forks: data.forks_count };

    statEls.forEach((el) => {
      const total = values[el.dataset.githubStat];
      if (!Number.isFinite(total) || total < 1000) return;
      // Keep the "+" the hero stats use
      const suffix = el.textContent.trim().endsWith('+') ? '+' : '';
      const duration = 2000;
      const startTime = performance.now();
      const step = (now) => {
        const t = Math.min((now - startTime) / duration, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        el.textContent = formatK(total * eased) + suffix;
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  } catch (error) {
    console.log('Could not fetch GitHub stars');
  }
}

fetchGitHubStars();

// ============================================
// Video Overlay
// ============================================
// Without JavaScript, or with Ctrl/Cmd/Shift-click, these stay ordinary links to the file.
document.querySelectorAll('a[data-video-overlay]').forEach(link => {
  if (typeof HTMLDialogElement === 'undefined') return;
  let dialog, video;

  link.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();

    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.className = 'video-overlay';
      dialog.setAttribute('aria-label', link.textContent.trim());

      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'video-overlay__close';
      close.setAttribute('aria-label', link.dataset.closeLabel || 'Close');
      close.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
      close.addEventListener('click', () => dialog.close());

      video = document.createElement('video');
      video.controls = true;
      video.playsInline = true;
      video.src = link.href;

      dialog.append(close, video);
      // The dialog itself is only hit outside the video and button, i.e. on the backdrop
      dialog.addEventListener('click', (ev) => { if (ev.target === dialog) dialog.close(); });
      // Not the 'close' event: browsers hold it until the next frame is drawn, so in a
      // hidden window the sound would carry on after the overlay is gone
      new MutationObserver(() => { if (!dialog.open) video.pause(); })
        .observe(dialog, { attributes: true, attributeFilter: ['open'] });
      document.body.appendChild(dialog);
    }

    dialog.showModal();
    video.currentTime = 0;
    video.play().catch(() => {});
  });
});

// ============================================
// Console Easter Egg
// ============================================
console.log(`
%c⬡ OpenNHP - Zero Trust Network Hiding Protocol

%c"In the dark forest of the Internet, 
 the safest strategy is to remain invisible."

%cInterested in contributing? 
→ https://github.com/OpenNHP/opennhp
→ https://discord.gg/CpyVmspx5x

%cProtocol Specification:
→ https://datatracker.ietf.org/doc/html/draft-opennhp-ztcpp-nhp
`, 
  'font-size: 20px; font-weight: bold; color: #00ff9d;',
  'font-size: 14px; color: #a0aec0; font-style: italic;',
  'font-size: 12px; color: #7c3aed;',
  'font-size: 12px; color: #00d4aa;'
);

