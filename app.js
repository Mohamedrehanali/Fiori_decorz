'use strict';

const DEFAULT_DATA = {
  colours: {
    lavenderPrimary: '#8b6fc9',
    lavenderSoft: '#ece4fa',
    lavenderDeep: '#4a3575',
    white: '#ffffff',
    textDark: '#2f224b',
  },
  site: {
    brandName: 'Fiori Decorz',
    tagline: 'Bespoke Floral Design, Weddings & Events',
    heroSubtitle:
      'Crafting dreamy lavender-kissed celebrations, timeless floral installations, and unforgettable moments.',
    ctaText: 'Get in touch',
    aboutTitle: 'About Us',
    aboutText:
      'At Fiori Decorz, we believe every celebration deserves artistry that feels effortless and deeply personal. From intimate floral arrangements to grand wedding stages and bespoke event styling, our team blends fresh botanicals, refined textures, and thoughtful design to bring your vision to life.',
    bookingTitle: 'How Booking Works',
    bookingSteps: [
      {
        step: '01',
        title: 'Share Your Vision',
        description:
          'Reach out via phone, WhatsApp, or Instagram with your event date, venue, and floral inspiration.',
      },
      {
        step: '02',
        title: 'Custom Design & Quote',
        description:
          'We curate a tailored moodboard, floral palette, and transparent proposal crafted around your style.',
      },
      {
        step: '03',
        title: 'Reserve & Celebrate',
        description:
          'Confirm your date with a booking deposit and let our team handle every floral detail on your big day.',
      },
    ],
  },
  services: [
    {
      id: 'weddings',
      title: 'Weddings',
      description: 'Stage, mandap, entrance and table flowers',
      tag: 'Signature',
    },
    {
      id: 'events',
      title: 'Events',
      description: 'Decor for birthdays, engagements and functions',
      tag: 'Bespoke',
    },
    {
      id: 'floral-design',
      title: 'Floral design',
      description: 'Bouquets, garlands and custom arrangements',
      tag: 'Artistry',
    },
  ],
  contacts: {
    phone: '+91 63040 77020',
    whatsapp: '+91 63040 77020',
    instagram: '@fiori__decorz',
    instagramUrl: 'https://www.instagram.com/fiori__decorz/',
  },
  projects: [
    {
      src: 'assets/projects/floral-arch.svg',
      alt: 'Lavender and white floral wedding arch installation',
      caption: 'Lavender & White Garden Arch',
    },
    {
      src: 'assets/projects/wedding-table.svg',
      alt: 'Bespoke wedding reception tablescape with floral runner',
      caption: 'Reception Floral Tablescape',
    },
    {
      src: 'assets/projects/event-backdrop.svg',
      alt: 'Elegant event floral backdrop and candle styling',
      caption: 'Evening Event Floral Backdrop',
    },
  ],
  videos: [
    {
      title: 'Wedding Stage Floral Transformation',
      src: '',
      poster: '',
      note: 'Bespoke stage styling and fresh floral installation from start to reveal.',
    },
    {
      title: 'Behind the Scenes: Event Styling',
      src: '',
      poster: '',
      note: 'A closer look at our lavender and white celebration styling details.',
    },
  ],
};

function applyColours(colours = {}) {
  const root = document.documentElement;
  if (colours.lavenderPrimary) root.style.setProperty('--lavender-primary', colours.lavenderPrimary);
  if (colours.lavenderSoft) root.style.setProperty('--lavender-soft', colours.lavenderSoft);
  if (colours.lavenderDeep) root.style.setProperty('--lavender-deep', colours.lavenderDeep);
  if (colours.white) root.style.setProperty('--white', colours.white);
  if (colours.textDark) root.style.setProperty('--text-dark', colours.textDark);
}

function sanitizeDigits(phone) {
  return String(phone || '').replace(/[^\d]/g, '');
}

function renderSite(data) {
  const site = { ...DEFAULT_DATA.site, ...(data.site || {}) };
  const contacts = { ...DEFAULT_DATA.contacts, ...(data.contacts || {}) };
  const services = Array.isArray(data.services) && data.services.length ? data.services : DEFAULT_DATA.services;
  const projects = Array.isArray(data.projects) && data.projects.length ? data.projects : DEFAULT_DATA.projects;
  const videos = Array.isArray(data.videos) ? data.videos : DEFAULT_DATA.videos;

  applyColours(data.colours);

  document.getElementById('nav-brand-name').textContent = site.brandName;
  document.getElementById('hero-brand-title').textContent = site.brandName;
  document.getElementById('hero-tagline').textContent = site.tagline;
  document.getElementById('hero-subtitle').textContent = site.heroSubtitle;
  document.getElementById('hero-cta-btn').textContent = site.ctaText;
  document.getElementById('about-cta-btn').textContent = site.ctaText;
  document.getElementById('about-title').textContent = site.aboutTitle;
  document.getElementById('about-text').textContent = site.aboutText;
  document.getElementById('booking-title').textContent = site.bookingTitle;
  document.getElementById('footer-brand').textContent = site.brandName;
  document.getElementById('footer-year').textContent = String(new Date().getFullYear());

  // Contacts
  const phoneDigits = sanitizeDigits(contacts.phone);
  const waDigits = sanitizeDigits(contacts.whatsapp || contacts.phone);
  const phoneLink = document.getElementById('contact-phone-link');
  const waLink = document.getElementById('contact-whatsapp-link');
  const igLink = document.getElementById('contact-instagram-link');

  phoneLink.href = `tel:+${phoneDigits}`;
  document.getElementById('contact-phone-text').textContent = contacts.phone;

  waLink.href = `https://wa.me/${waDigits}`;
  document.getElementById('contact-whatsapp-text').textContent = contacts.whatsapp || contacts.phone;

  igLink.href = contacts.instagramUrl || 'https://www.instagram.com/fiori__decorz/';
  document.getElementById('contact-instagram-text').textContent = contacts.instagram;

  /*
    From Uiverse.io by kamehame-ha -
    https://uiverse.io/kamehame-ha/chilly-snake-91
    MIT License, Copyright (c) kamehame-ha (kameHame HA)
  */
  const serviceShowcase = document.getElementById('service-showcase');
  const shadeClasses = ['service-tile--royal', 'service-tile--lilac', 'service-tile--plum'];
  serviceShowcase.innerHTML = '';
  serviceShowcase.classList.remove('has-active');

  services.forEach((svc, idx) => {
    const tile = document.createElement('article');
    tile.className = `service-tile ${shadeClasses[idx % shadeClasses.length]}`;
    tile.tabIndex = 0;

    const title = document.createElement('p');
    title.className = 'service-tile-title';
    title.textContent = svc.title;

    const desc = document.createElement('p');
    desc.className = 'service-tile-desc';
    desc.textContent = svc.description;

    tile.append(title, desc);
    tile.addEventListener('click', (e) => {
      e.stopPropagation();
      const wasActive = tile.classList.contains('is-active');
      serviceShowcase.querySelectorAll('.service-tile').forEach((el) => el.classList.remove('is-active'));
      if (wasActive) {
        serviceShowcase.classList.remove('has-active');
      } else {
        tile.classList.add('is-active');
        serviceShowcase.classList.add('has-active');
      }
    });

    serviceShowcase.appendChild(tile);
  });

  // Booking 3 steps
  const bookingGrid = document.getElementById('booking-grid');
  bookingGrid.innerHTML = '';
  (site.bookingSteps || DEFAULT_DATA.site.bookingSteps).forEach((item, idx) => {
    const card = document.createElement('article');
    card.className = 'booking-card glass-card';

    const num = document.createElement('div');
    num.className = 'booking-step-num';
    num.textContent = item.step || `0${idx + 1}`;

    const title = document.createElement('h3');
    title.className = 'booking-step-title';
    title.textContent = item.title;

    const desc = document.createElement('p');
    desc.className = 'booking-step-desc';
    desc.textContent = item.description;

    card.append(num, title, desc);
    bookingGrid.appendChild(card);
  });

  // Videos
  renderVideos(videos);

  // My Projects 3D Ring
  renderProjectsRing(projects);
}

function attachMediaFallback(el, src) {
  if (!el || !src || src.startsWith('data:') || src.startsWith('http')) return;
  if (!src.startsWith('assets/projects/') && !src.startsWith('assets/videos/')) return;
  let retried = false;
  el.addEventListener('error', () => {
    if (retried) return;
    retried = true;
    const fallbackUrl = `/api/admin-api?action=public-media&path=${encodeURIComponent(src)}`;
    if (el.tagName === 'SOURCE' && el.parentElement) {
      el.src = fallbackUrl;
      el.parentElement.load();
    } else {
      el.src = fallbackUrl;
    }
  });
}

function getYouTubeId(url) {
  if (!url) return '';
  const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([\w-]{6,})/);
  return ytMatch ? ytMatch[1] : '';
}

function getEmbedUrl(url) {
  const id = getYouTubeId(url);
  return id ? `https://www.youtube.com/embed/${id}` : '';
}

let activeVideos = [];
let videoSlideIndex = 0;

function getVideosPerView() {
  return window.innerWidth >= 768 && activeVideos.length > 1 ? 2 : 1;
}

function updateVideoCarousel() {
  const track = document.getElementById('videos-grid');
  const cards = track.querySelectorAll('.video-card');
  const dotsWrap = document.getElementById('videos-dots');
  const nav = document.getElementById('videos-nav');
  if (!cards.length) {
    nav.hidden = true;
    return;
  }

  const perView = getVideosPerView();
  const maxIndex = Math.max(0, activeVideos.length - perView);
  if (videoSlideIndex > maxIndex) videoSlideIndex = maxIndex;

  nav.hidden = maxIndex === 0;

  const firstCard = cards[0];
  const gapPx = 20;
  const stepPx = firstCard.getBoundingClientRect().width + gapPx;
  track.style.transform = `translateX(${-videoSlideIndex * stepPx}px)`;

  dotsWrap.innerHTML = '';
  for (let i = 0; i <= maxIndex; i += 1) {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = `video-dot${i === videoSlideIndex ? ' is-active' : ''}`;
    dot.setAttribute('aria-label', `Show video slide ${i + 1}`);
    dot.addEventListener('click', () => {
      videoSlideIndex = i;
      updateVideoCarousel();
    });
    dotsWrap.appendChild(dot);
  }
}

function stopActiveVideoPlayback() {
  const stage = document.getElementById('video-modal-stage');
  stage.querySelectorAll('video').forEach((v) => {
    v.pause();
    v.currentTime = 0;
  });
  stage.innerHTML = '';
}

function openVideoModal(vid) {
  stopActiveVideoPlayback();

  const modal = document.getElementById('video-modal');
  const stage = document.getElementById('video-modal-stage');
  const titleEl = document.getElementById('video-modal-title');
  const descEl = document.getElementById('video-modal-desc');

  const embedUrl = getEmbedUrl(vid.src);
  if (embedUrl) {
    const iframe = document.createElement('iframe');
    iframe.src = `${embedUrl}?autoplay=1&rel=0`;
    iframe.title = vid.title || 'Fiori Decorz video';
    iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    stage.appendChild(iframe);
  } else if (vid.src) {
    const videoEl = document.createElement('video');
    videoEl.controls = true;
    videoEl.autoplay = true;
    videoEl.playsInline = true;
    if (vid.poster) videoEl.poster = vid.poster;
    const source = document.createElement('source');
    source.src = vid.src;
    attachMediaFallback(source, vid.src);
    videoEl.appendChild(source);
    stage.appendChild(videoEl);
  }

  titleEl.textContent = vid.title || 'Event Reel';
  descEl.textContent = vid.note || '';

  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  document.getElementById('video-modal-close').focus();
}

function closeVideoModal() {
  const modal = document.getElementById('video-modal');
  if (modal.hidden) return;
  stopActiveVideoPlayback();
  modal.hidden = true;
  if (document.getElementById('contact-view').hidden && document.getElementById('project-lightbox').hidden) {
    document.body.style.overflow = '';
  }
}

function renderVideos(videos) {
  activeVideos = videos;
  videoSlideIndex = 0;

  const grid = document.getElementById('videos-grid');
  grid.innerHTML = '';

  videos.forEach((vid) => {
    const card = document.createElement('article');
    card.className = 'video-card glass-card';

    const frame = document.createElement('div');
    frame.className = 'video-frame';

    const ytId = getYouTubeId(vid.src);
    const isSampleSvg =
      vid.poster === 'assets/projects/floral-arch.svg' ||
      vid.poster === 'assets/projects/event-backdrop.svg';
    const hasCustomPoster = Boolean(vid.poster && !isSampleSvg);
    const thumbSrc = hasCustomPoster
      ? vid.poster
      : ytId
        ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`
        : '';

    if (vid.src) {
      const thumbBtn = document.createElement('button');
      thumbBtn.type = 'button';
      thumbBtn.className = 'video-thumb-btn';
      thumbBtn.setAttribute('aria-label', `Play ${vid.title || 'video'}`);

      if (thumbSrc) {
        const img = document.createElement('img');
        img.className = 'video-thumb-img';
        img.src = thumbSrc;
        img.alt = vid.title || 'Video thumbnail';
        attachMediaFallback(img, thumbSrc);
        thumbBtn.appendChild(img);
      } else if (!ytId) {
        const previewVid = document.createElement('video');
        previewVid.className = 'video-thumb-img';
        previewVid.preload = 'metadata';
        previewVid.muted = true;
        previewVid.playsInline = true;
        previewVid.src = vid.src.startsWith('data:') ? vid.src : `${vid.src}#t=0.5`;
        attachMediaFallback(previewVid, vid.src);
        thumbBtn.appendChild(previewVid);
      }

      const playBtn = document.createElement('span');
      playBtn.className = 'video-play-btn';
      playBtn.setAttribute('aria-hidden', 'true');
      playBtn.innerHTML =
        '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
      thumbBtn.appendChild(playBtn);

      thumbBtn.addEventListener('click', () => openVideoModal(vid));
      frame.appendChild(thumbBtn);
    } else {
      const placeholder = document.createElement('div');
      placeholder.className = 'video-placeholder';
      if (thumbSrc) {
        const img = document.createElement('img');
        img.src = thumbSrc;
        img.alt = vid.title || 'Video preview';
        placeholder.appendChild(img);
      } else {
        const badge = document.createElement('span');
        badge.className = 'video-placeholder-badge';
        badge.textContent = 'Video Coming Soon';
        placeholder.appendChild(badge);
      }
      frame.appendChild(placeholder);
    }

    const title = document.createElement('h3');
    title.className = 'video-title';
    title.textContent = vid.title || 'Event Reel';

    card.append(frame, title);

    const rawNote = String(vid.note || '').trim();
    const isAdminHint = /add your (mp4|video file|embed url)|in admin|admin panel/i.test(rawNote);
    if (rawNote && !isAdminHint) {
      const note = document.createElement('p');
      note.className = 'video-note';
      note.textContent = rawNote;
      card.appendChild(note);
    }

    grid.appendChild(card);
  });

  requestAnimationFrame(updateVideoCarousel);
}

/*
  From Uiverse.io by ilkhoeri -
  https://uiverse.io/ilkhoeri/swift-panda-38
  MIT License, Copyright (c) ilkhoeri (ilkhoeri)
*/
let activeProjects = [];
let activeProjectIndex = 0;
let lightboxIndex = 0;
let projectAutoTimer = null;
let projectResumeTimer = null;
let isProjectsHovered = false;

function renderProjectsRing(projects) {
  activeProjects = projects;
  activeProjectIndex = 0;

  const orbit = document.getElementById('projects-ring-orbit');
  const dots = document.getElementById('projects-dots');
  orbit.innerHTML = '';
  dots.innerHTML = '';
  orbit.style.setProperty('--quantity', String(Math.max(1, projects.length)));

  projects.forEach((proj, idx) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'projects-ring-card';
    card.style.setProperty('--index', String(idx));
    card.style.setProperty('--color-card', '154, 123, 214');
    card.setAttribute('aria-label', proj.caption || proj.alt || `View project ${idx + 1}`);

    const img = document.createElement('img');
    img.className = 'projects-ring-img';
    img.src = proj.src;
    img.alt = proj.alt || proj.caption || `Fiori Decorz project ${idx + 1}`;
    img.loading = idx === 0 ? 'eager' : 'lazy';
    attachMediaFallback(img, proj.src);

    card.appendChild(img);

    if (proj.caption) {
      const caption = document.createElement('span');
      caption.className = 'projects-ring-caption';
      caption.textContent = proj.caption;
      card.appendChild(caption);
    }

    card.addEventListener('click', () => {
      if (idx !== activeProjectIndex) {
        setActiveProject(idx);
        pauseForManualInteraction();
      } else {
        openProjectLightbox(idx);
      }
    });
    orbit.appendChild(card);

    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'projects-dot';
    dot.setAttribute('aria-label', `Show project ${idx + 1}`);
    dot.addEventListener('click', () => {
      setActiveProject(idx);
      pauseForManualInteraction();
    });
    dots.appendChild(dot);
  });

  updateProjectsCarousel();
  startProjectAutoplay();
}

function updateProjectsCarousel() {
  const cards = document.querySelectorAll('#projects-ring-orbit .projects-ring-card');
  const dots = document.querySelectorAll('#projects-dots .projects-dot');
  const total = activeProjects.length;
  if (!total) return;

  cards.forEach((card, idx) => {
    let offset = idx - activeProjectIndex;
    if (offset > total / 2) offset -= total;
    if (offset < -total / 2) offset += total;
    const absOffset = Math.abs(offset);

    card.style.setProperty('--offset', String(offset));
    card.style.setProperty('--abs-offset', String(absOffset));
    card.classList.toggle('is-center', offset === 0);
    card.classList.toggle('is-hidden-far', absOffset > 2);
  });

  dots.forEach((dot, idx) => {
    dot.classList.toggle('is-active', idx === activeProjectIndex);
  });
}

function setActiveProject(nextIndex) {
  const total = activeProjects.length;
  if (!total) return;
  activeProjectIndex = (nextIndex + total) % total;
  updateProjectsCarousel();
}

function stopProjectAutoplay() {
  if (projectAutoTimer) {
    clearInterval(projectAutoTimer);
    projectAutoTimer = null;
  }
  if (projectResumeTimer) {
    clearTimeout(projectResumeTimer);
    projectResumeTimer = null;
  }
}

function startProjectAutoplay() {
  if (projectAutoTimer) clearInterval(projectAutoTimer);
  if (activeProjects.length <= 1 || isProjectsHovered) return;
  const lightbox = document.getElementById('project-lightbox');
  if (lightbox && !lightbox.hidden) return;
  projectAutoTimer = setInterval(() => {
    setActiveProject(activeProjectIndex + 1);
  }, 3000);
}

function pauseForManualInteraction() {
  stopProjectAutoplay();
  if (activeProjects.length <= 1) return;
  projectResumeTimer = setTimeout(() => {
    projectResumeTimer = null;
    startProjectAutoplay();
  }, 5000);
}

function showLightboxSlide(idx) {
  const total = activeProjects.length;
  if (!total) return;
  lightboxIndex = (idx + total) % total;
  const proj = activeProjects[lightboxIndex];

  const img = document.getElementById('project-lightbox-img');
  const titleEl = document.getElementById('project-lightbox-title');
  const descEl = document.getElementById('project-lightbox-desc');

  img.src = proj.src;
  img.alt = proj.alt || proj.caption || 'Fiori Decorz project';
  attachMediaFallback(img, proj.src);
  titleEl.textContent = proj.caption || 'Fiori Decorz Project';
  descEl.textContent = proj.alt && proj.alt !== proj.caption ? proj.alt : '';

  setActiveProject(lightboxIndex);
}

function openProjectLightbox(idx) {
  const lightbox = document.getElementById('project-lightbox');
  stopProjectAutoplay();
  showLightboxSlide(idx);
  lightbox.hidden = false;
  document.body.style.overflow = 'hidden';
  document.getElementById('project-lightbox-close').focus();
}

function closeProjectLightbox() {
  const lightbox = document.getElementById('project-lightbox');
  if (lightbox.hidden) return;
  lightbox.hidden = true;
  pauseForManualInteraction();
  if (document.getElementById('contact-view').hidden) {
    document.body.style.overflow = '';
  }
}

function openContactView() {
  const view = document.getElementById('contact-view');
  view.hidden = false;
  document.body.style.overflow = 'hidden';
  closeMobileMenu();
  document.getElementById('contact-close-btn').focus();
}

function closeContactView() {
  const view = document.getElementById('contact-view');
  view.hidden = true;
  document.body.style.overflow = '';
}

function closeMobileMenu() {
  const menu = document.getElementById('mobile-menu');
  const toggle = document.getElementById('menu-toggle');
  menu.hidden = true;
  toggle.setAttribute('aria-expanded', 'false');
}

function toggleMobileMenu() {
  const menu = document.getElementById('mobile-menu');
  const toggle = document.getElementById('menu-toggle');
  const willOpen = menu.hidden;
  menu.hidden = !willOpen;
  toggle.setAttribute('aria-expanded', String(willOpen));
}

function ensureHomeOnStart() {
  closeContactView();
  if (window.location.hash && window.location.hash !== '#home') {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function isLocalOrPreviewHost() {
  if (window.location.protocol === 'file:') return true;
  const host = window.location.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return true;
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return true;
  return false;
}

async function loadData() {
  if (window.location.search.includes('preview=1')) {
    try {
      const previewRaw = sessionStorage.getItem('fiori_preview_data');
      if (previewRaw) {
        renderSite(JSON.parse(previewRaw));
        return;
      }
    } catch {
      // Fall back to demo/live data if preview payload is invalid
    }
  }

  if (isLocalOrPreviewHost()) {
    try {
      const demoRaw = localStorage.getItem('fiori_demo_data');
      if (demoRaw) {
        renderSite(JSON.parse(demoRaw));
        return;
      }
    } catch {
      // Fall back to data.json if localStorage demo data is invalid
    }
  }

  try {
    const apiRes = await fetch(`/api/admin-api?action=public-data&t=${Date.now()}`, {
      cache: 'no-store',
    });
    if (apiRes.ok) {
      const payload = await apiRes.json();
      if (payload && payload.ok && payload.data) {
        renderSite(payload.data);
        return;
      }
    }
  } catch {
    // Fall back to static data.json when serverless API is unavailable (e.g. local static server)
  }

  try {
    const res = await fetch(`data.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error('Unable to fetch data.json');
    const json = await res.json();
    renderSite(json);
  } catch {
    renderSite(DEFAULT_DATA);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  ensureHomeOnStart();
  loadData();

  document.getElementById('menu-toggle').addEventListener('click', toggleMobileMenu);

  document.querySelectorAll('[data-nav-link]').forEach((link) => {
    link.addEventListener('click', () => {
      closeMobileMenu();
    });
  });

  ['nav-contact-btn', 'mobile-contact-btn', 'hero-cta-btn', 'about-cta-btn', 'footer-contact-btn'].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) btn.addEventListener('click', openContactView);
  });

  document.getElementById('contact-close-btn').addEventListener('click', closeContactView);
  document.getElementById('contact-backdrop').addEventListener('click', closeContactView);

  document.addEventListener('click', (e) => {
    const showcase = document.getElementById('service-showcase');
    if (showcase && !e.target.closest('.service-tile')) {
      showcase.classList.remove('has-active');
      showcase.querySelectorAll('.service-tile').forEach((el) => el.classList.remove('is-active'));
    }
  });

  document.getElementById('projects-prev').addEventListener('click', () => {
    setActiveProject(activeProjectIndex - 1);
    pauseForManualInteraction();
  });

  document.getElementById('projects-next').addEventListener('click', () => {
    setActiveProject(activeProjectIndex + 1);
    pauseForManualInteraction();
  });

  const projectsStage = document.getElementById('projects-ring-stage');
  projectsStage.addEventListener('mouseenter', () => {
    isProjectsHovered = true;
    stopProjectAutoplay();
  });
  projectsStage.addEventListener('mouseleave', () => {
    isProjectsHovered = false;
    if (document.getElementById('project-lightbox').hidden) {
      startProjectAutoplay();
    }
  });

  let touchStartX = 0;
  let touchStartY = 0;
  projectsStage.addEventListener(
    'touchstart',
    (e) => {
      if (!e.touches.length) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      stopProjectAutoplay();
    },
    { passive: true }
  );
  projectsStage.addEventListener(
    'touchend',
    (e) => {
      if (!e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        setActiveProject(activeProjectIndex + (dx < 0 ? 1 : -1));
      }
      pauseForManualInteraction();
    },
    { passive: true }
  );

  document.getElementById('lightbox-prev').addEventListener('click', () => {
    showLightboxSlide(lightboxIndex - 1);
  });

  document.getElementById('lightbox-next').addEventListener('click', () => {
    showLightboxSlide(lightboxIndex + 1);
  });

  document.getElementById('videos-prev').addEventListener('click', () => {
    const maxIndex = Math.max(0, activeVideos.length - getVideosPerView());
    videoSlideIndex = videoSlideIndex <= 0 ? maxIndex : videoSlideIndex - 1;
    updateVideoCarousel();
  });

  document.getElementById('videos-next').addEventListener('click', () => {
    const maxIndex = Math.max(0, activeVideos.length - getVideosPerView());
    videoSlideIndex = videoSlideIndex >= maxIndex ? 0 : videoSlideIndex + 1;
    updateVideoCarousel();
  });

  const videosViewport = document.getElementById('videos-viewport');
  let vidTouchStartX = 0;
  let vidTouchStartY = 0;
  videosViewport.addEventListener(
    'touchstart',
    (e) => {
      if (!e.touches.length) return;
      vidTouchStartX = e.touches[0].clientX;
      vidTouchStartY = e.touches[0].clientY;
    },
    { passive: true }
  );
  videosViewport.addEventListener(
    'touchend',
    (e) => {
      if (!e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - vidTouchStartX;
      const dy = e.changedTouches[0].clientY - vidTouchStartY;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        const maxIndex = Math.max(0, activeVideos.length - getVideosPerView());
        if (dx < 0) {
          videoSlideIndex = videoSlideIndex >= maxIndex ? 0 : videoSlideIndex + 1;
        } else {
          videoSlideIndex = videoSlideIndex <= 0 ? maxIndex : videoSlideIndex - 1;
        }
        updateVideoCarousel();
      }
    },
    { passive: true }
  );

  window.addEventListener('resize', updateVideoCarousel);

  document.getElementById('video-modal-close').addEventListener('click', closeVideoModal);
  document.getElementById('video-modal-backdrop').addEventListener('click', closeVideoModal);

  document.getElementById('project-lightbox-close').addEventListener('click', closeProjectLightbox);
  document.getElementById('project-lightbox-backdrop').addEventListener('click', closeProjectLightbox);

  document.addEventListener('keydown', (e) => {
    const lightboxOpen = !document.getElementById('project-lightbox').hidden;
    if (e.key === 'Escape') {
      closeVideoModal();
      closeProjectLightbox();
      closeContactView();
      closeMobileMenu();
    } else if (lightboxOpen && e.key === 'ArrowLeft') {
      showLightboxSlide(lightboxIndex - 1);
    } else if (lightboxOpen && e.key === 'ArrowRight') {
      showLightboxSlide(lightboxIndex + 1);
    }
  });
});
