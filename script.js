/**
 * inde:go — Home & Archive Page Interactions
 * - Only the Category button toggles Header <-> Header2
 * - Center Header text and right Header logo return to Home
 * - 1학기 정규 활동 -> 2026_1_1, 단기 활동 -> 2026_1_2; other menu items keep hover/click feedback only
 * - HomeAnimation waits until the user scrolls so the inde:go logo reaches lower 1/3 of viewport,
 *   then plays a 2s left-right ticking stop-motion gather into exact Figma positions
 * - Once settled, each blue cutout object can be hovered (stop-motion wiggle) and dragged anywhere
 *   on the Home page (above all Home content, strictly below Header)
 * - 2026_1_2 Select Buttons peek matching HoverAni(1..4) photos on hover, retract on leave/click,
 *   and open their Instagram post in a new tab
 */

(function () {
  const sitePage = document.getElementById('sitePage');
  const pageBg = document.getElementById('pageBg');
  const shell = document.getElementById('categoryShell');
  const toggleBtn = document.getElementById('categoryToggleBtn');
  const closeBtn = document.getElementById('categoryCloseBtn');
  const titleLink = document.getElementById('headerTitleLink');
  const logoLink = document.getElementById('headerLogoLink');
  const dropdown = document.getElementById('categoryDropdown');

  const homeView = document.getElementById('homeView');
  const homeLogoWrap = homeView ? homeView.querySelector('.logotype-wrap') : null;
  const homeAnimStage = document.getElementById('homeAnimStage');
  const archive202611View = document.getElementById('archive202611View');
  const archive202612View = document.getElementById('archive202612View');
  const archive2026S1View = document.getElementById('archive2026S1View');
  const archive202621View = document.getElementById('archive202621View');
  const archive202622View = document.getElementById('archive202622View');

  const studyCarousel = document.getElementById('studyCarousel');
  const studyCarouselTrack = document.getElementById('studyCarouselTrack');
  const studyPrevBtn = document.getElementById('studyPrevBtn');
  const studyNextBtn = document.getElementById('studyNextBtn');

  const workshopCarousel = document.getElementById('workshopCarousel');
  const workshopCarouselTrack = document.getElementById('workshopCarouselTrack');
  const workshopPrevBtn = document.getElementById('workshopPrevBtn');
  const workshopNextBtn = document.getElementById('workshopNextBtn');

  const designStudyCarousel = document.getElementById('designStudyCarousel');
  const designStudyCarouselTrack = document.getElementById('designStudyCarouselTrack');
  const designStudyPrevBtn = document.getElementById('designStudyPrevBtn');
  const designStudyNextBtn = document.getElementById('designStudyNextBtn');

  const workshopExplainOverlay = document.getElementById('workshopExplainOverlay');
  const workshopExplainStage = document.getElementById('workshopExplainStage');
  const workshopExplainImg = document.getElementById('workshopExplainImg');
  const explainBoardCard = document.getElementById('explainBoardCard');
  const explainBoardTitle = document.getElementById('explainBoardTitle');
  const explainBoardMedia = document.getElementById('explainBoardMedia');
  const explainBoardImg = document.getElementById('explainBoardImg');
  const explainPrevBtn = document.getElementById('explainPrevBtn');
  const explainNextBtn = document.getElementById('explainNextBtn');

  if (
    !sitePage ||
    !pageBg ||
    !shell ||
    !toggleBtn ||
    !closeBtn ||
    !logoLink ||
    !dropdown ||
    !homeView ||
    !archive202611View ||
    !archive202612View ||
    !archive2026S1View ||
    !archive202621View ||
    !archive202622View
  ) {
    return;
  }

  const archiveViews = {
    '2026_1_1': {
      el: archive202611View,
      hash: '#archive/2026-1-1',
      title: 'inde:go — 정규 활동',
    },
    '2026_1_2': {
      el: archive202612View,
      hash: '#archive/2026-1-2',
      title: 'inde:go — 단기 활동',
    },
    '2026_S_1': {
      el: archive2026S1View,
      hash: '#archive/2026-s-1',
      title: 'inde:go — 도둑질 워크숍',
    },
    '2026_2_1': {
      el: archive202621View,
      hash: '#archive/2026-2-1',
      title: 'inde:go — 디자인 스터디',
    },
    '2026_2_2': {
      el: archive202622View,
      hash: '#archive/2026-2-2',
      title: 'inde:go — 필드 스터디',
    },
  };

  const yearBtns = Array.from(dropdown.querySelectorAll('button.category-year-btn'));
  const categoryLinks = Array.from(dropdown.querySelectorAll('.category-link'));
  const hoverPeekCards = Array.from(document.querySelectorAll('.archive-select-card--hover-peek'));
  const suppressedPeekCards = new WeakSet();

  const HOME_ANIM_DURATION_MS = 2000;

  let currentYear = '2026';
  let hasTriggeredHomeAnim = false;
  let homeAnimSettleTimer = null;

  // Pixel-accurate silhouette hit-testing & drag-and-drop for the 9 cutout objects
  const HIT_CANVAS_SIZE = 128;
  const ALPHA_THRESHOLD = 25;
  let currentHoveredEntry = null;
  let topObjectZIndex = 10;

  // Initialize entries with Figma stacking order (DOM order -> z-index 1..9)
  const animEntries = homeAnimStage
    ? Array.from(homeAnimStage.querySelectorAll('.home-anim-item')).map((itemEl, index) => {
        const z = index + 1;
        itemEl.style.zIndex = String(z);
        return {
          itemEl,
          poseEl: itemEl.querySelector('.home-anim-pose'),
          imgEl: itemEl.querySelector('img'),
          alphaData: null,
          hitFailed: false,
          zIndex: z,
          dx: 0,
          dy: 0,
          dropTimer: null,
        };
      })
    : [];

  // Active drag state
  const dragState = {
    active: false,
    pointerId: null,
    entry: null,
    startPageX: 0,
    startPageY: 0,
    originDx: 0,
    originDy: 0,
    lastClientX: 0,
    lastClientY: 0,
    tilt: 0,
    targetTilt: 0,
    tiltRafId: null,
  };

  function buildHitMask(entry) {
    if (entry.alphaData || entry.hitFailed) return;
    const img = entry.imgEl;
    if (!img || !img.complete || img.naturalWidth === 0 || img.naturalHeight === 0) return;

    try {
      const canvas = document.createElement('canvas');
      canvas.width = HIT_CANVAS_SIZE;
      canvas.height = HIT_CANVAS_SIZE;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        entry.hitFailed = true;
        return;
      }

      ctx.save();
      ctx.translate(HIT_CANVAS_SIZE / 2, HIT_CANVAS_SIZE / 2);

      if (entry.poseEl) {
        const isMobile = window.innerWidth <= 768;
        if (entry.poseEl.classList.contains('home-anim-pose--flip-rot90')) {
          ctx.rotate(Math.PI / 2);
          if (!isMobile) ctx.scale(1, -1);
        } else if (entry.poseEl.classList.contains('home-anim-pose--rot90')) {
          ctx.rotate(Math.PI / 2);
        } else if (entry.poseEl.classList.contains('home-anim-pose--flip-rot180')) {
          if (!isMobile) {
            ctx.rotate(Math.PI);
            ctx.scale(1, -1);
          }
        }
      }

      const natW = img.naturalWidth;
      const natH = img.naturalHeight;
      const scale = Math.max(HIT_CANVAS_SIZE / natW, HIT_CANVAS_SIZE / natH);
      const drawW = natW * scale;
      const drawH = natH * scale;
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      const imageData = ctx.getImageData(0, 0, HIT_CANVAS_SIZE, HIT_CANVAS_SIZE).data;
      const alpha = new Uint8Array(HIT_CANVAS_SIZE * HIT_CANVAS_SIZE);
      for (let i = 0; i < alpha.length; i += 1) {
        alpha[i] = imageData[i * 4 + 3];
      }
      entry.alphaData = alpha;
    } catch (_err) {
      entry.hitFailed = true;
    }
  }

  function isPointOverHeader(clientX, clientY) {
    const headerRect = shell.getBoundingClientRect();
    return (
      clientX >= headerRect.left &&
      clientX <= headerRect.right &&
      clientY >= headerRect.top &&
      clientY <= headerRect.bottom
    );
  }

  function hitTestHomeObject(clientX, clientY) {
    if (
      !homeAnimStage ||
      !homeAnimStage.classList.contains('is-settled') ||
      sitePage.dataset.view !== 'home' ||
      shell.dataset.open === 'true'
    ) {
      return null;
    }

    if (isPointOverHeader(clientX, clientY)) {
      return null;
    }

    // Check highest painted object first so stacked cutouts hit-test accurately
    const sorted = animEntries.slice().sort((a, b) => b.zIndex - a.zIndex);

    for (let i = 0; i < sorted.length; i += 1) {
      const entry = sorted[i];
      const rect = entry.itemEl.getBoundingClientRect();
      if (
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom ||
        rect.width <= 0 ||
        rect.height <= 0
      ) {
        continue;
      }

      buildHitMask(entry);

      const u = (clientX - rect.left) / rect.width;
      const v = (clientY - rect.top) / rect.height;

      if (entry.alphaData) {
        const px = Math.min(HIT_CANVAS_SIZE - 1, Math.max(0, Math.floor(u * HIT_CANVAS_SIZE)));
        const py = Math.min(HIT_CANVAS_SIZE - 1, Math.max(0, Math.floor(v * HIT_CANVAS_SIZE)));
        if (entry.alphaData[py * HIT_CANVAS_SIZE + px] > ALPHA_THRESHOLD) {
          return entry;
        }
      } else {
        const distFromCenter = Math.hypot(u - 0.5, v - 0.5);
        if (distFromCenter <= 0.34) {
          return entry;
        }
      }
    }

    return null;
  }

  function setHoveredEntry(nextEntry) {
    if (dragState.active) {
      if (currentHoveredEntry) {
        currentHoveredEntry.itemEl.classList.remove('is-hovered');
        currentHoveredEntry = null;
      }
      document.body.classList.remove('home-object-hover');
      return;
    }

    if (currentHoveredEntry === nextEntry) return;
    if (currentHoveredEntry) {
      currentHoveredEntry.itemEl.classList.remove('is-hovered');
    }
    currentHoveredEntry = nextEntry;
    if (currentHoveredEntry) {
      currentHoveredEntry.itemEl.classList.add('is-hovered');
      document.body.classList.add('home-object-hover');
    } else {
      document.body.classList.remove('home-object-hover');
    }
  }

  function applyEntryOffset(entry, dx, dy) {
    entry.dx = dx;
    entry.dy = dy;
    entry.itemEl.style.setProperty('--dx', `${dx.toFixed(1)}px`);
    entry.itemEl.style.setProperty('--dy', `${dy.toFixed(1)}px`);
  }

  function clampDragOffset(entry, rawDx, rawDy) {
    // Allow dropping freely anywhere across the entire Home page without losing the object off-canvas
    const pageRect = sitePage.getBoundingClientRect();
    const itemRect = entry.itemEl.getBoundingClientRect();
    const baseLeft = itemRect.left - entry.dx;
    const baseTop = itemRect.top - entry.dy;
    const marginX = itemRect.width * 0.25;
    const marginY = itemRect.height * 0.25;

    const minDx = pageRect.left - baseLeft - marginX;
    const maxDx = pageRect.right - baseLeft - itemRect.width + marginX;
    const minDy = pageRect.top - baseTop - marginY;
    const maxDy = pageRect.bottom - baseTop - itemRect.height + marginY;

    return {
      dx: Math.min(maxDx, Math.max(minDx, rawDx)),
      dy: Math.min(maxDy, Math.max(minDy, rawDy)),
    };
  }

  function stepDragTilt() {
    if (!dragState.active || !dragState.entry) {
      dragState.tiltRafId = null;
      return;
    }

    // Gently decay target tilt back toward a slight lifted angle when pointer pauses
    dragState.targetTilt *= 0.86;
    dragState.tilt += (dragState.targetTilt - dragState.tilt) * 0.22;
    dragState.entry.itemEl.style.setProperty('--drag-tilt', `${dragState.tilt.toFixed(2)}deg`);

    dragState.tiltRafId = window.requestAnimationFrame(stepDragTilt);
  }

  function startDraggingEntry(entry, event) {
    if (entry.dropTimer) {
      window.clearTimeout(entry.dropTimer);
      entry.dropTimer = null;
    }
    entry.itemEl.classList.remove('is-dropping', 'is-hovered');

    // Bring grabbed object above sibling cutouts (still stays strictly below Header z-30)
    topObjectZIndex += 1;
    entry.zIndex = topObjectZIndex;
    entry.itemEl.style.zIndex = String(entry.zIndex);

    dragState.active = true;
    dragState.pointerId = event.pointerId;
    dragState.entry = entry;
    dragState.startPageX = event.clientX + window.scrollX;
    dragState.startPageY = event.clientY + window.scrollY;
    dragState.originDx = entry.dx;
    dragState.originDy = entry.dy;
    dragState.lastClientX = event.clientX;
    dragState.lastClientY = event.clientY;
    dragState.tilt = (entry.itemEl.matches('.home-anim-item--2, .home-anim-item--4, .home-anim-item--5, .home-anim-item--7') ? -2.2 : 2.2);
    dragState.targetTilt = dragState.tilt;

    entry.itemEl.style.setProperty('--drag-tilt', `${dragState.tilt.toFixed(2)}deg`);
    entry.itemEl.classList.add('is-dragging');

    setHoveredEntry(null);
    document.body.classList.add('home-object-dragging');

    if (!dragState.tiltRafId) {
      dragState.tiltRafId = window.requestAnimationFrame(stepDragTilt);
    }
  }

  function updateDragPosition(event) {
    if (!dragState.active || !dragState.entry) return;

    const currentPageX = event.clientX + window.scrollX;
    const currentPageY = event.clientY + window.scrollY;
    const rawDx = dragState.originDx + (currentPageX - dragState.startPageX);
    const rawDy = dragState.originDy + (currentPageY - dragState.startPageY);
    const clamped = clampDragOffset(dragState.entry, rawDx, rawDy);

    applyEntryOffset(dragState.entry, clamped.dx, clamped.dy);

    // Subtle physical swing tilt based on horizontal drag velocity
    const velocityX = event.clientX - dragState.lastClientX;
    dragState.lastClientX = event.clientX;
    dragState.lastClientY = event.clientY;
    const nextTilt = Math.max(-9, Math.min(9, velocityX * 0.45));
    if (Math.abs(velocityX) > 0.5) {
      dragState.targetTilt = nextTilt;
    }
  }

  function finishDraggingEntry(clientX, clientY) {
    if (!dragState.active || !dragState.entry) return;

    const entry = dragState.entry;
    if (dragState.tiltRafId) {
      window.cancelAnimationFrame(dragState.tiltRafId);
      dragState.tiltRafId = null;
    }

    entry.itemEl.style.setProperty('--drag-tilt', `${dragState.tilt.toFixed(2)}deg`);
    entry.itemEl.classList.remove('is-dragging');
    document.body.classList.remove('home-object-dragging');

    dragState.active = false;
    dragState.pointerId = null;
    dragState.entry = null;

    // Tactile settle-down animation onto the paper
    void entry.itemEl.offsetWidth;
    entry.itemEl.classList.add('is-dropping');
    entry.dropTimer = window.setTimeout(() => {
      entry.itemEl.classList.remove('is-dropping');
      entry.dropTimer = null;
      if (typeof clientX === 'number' && typeof clientY === 'number') {
        setHoveredEntry(hitTestHomeObject(clientX, clientY));
      }
    }, 260);
  }

  function cancelActiveDragImmediate() {
    if (!dragState.active || !dragState.entry) return;
    if (dragState.tiltRafId) {
      window.cancelAnimationFrame(dragState.tiltRafId);
      dragState.tiltRafId = null;
    }
    dragState.entry.itemEl.classList.remove('is-dragging', 'is-dropping');
    document.body.classList.remove('home-object-dragging', 'home-object-hover');
    dragState.active = false;
    dragState.pointerId = null;
    dragState.entry = null;
  }

  function settleHomeAnimation() {
    if (homeAnimSettleTimer) {
      window.clearTimeout(homeAnimSettleTimer);
      homeAnimSettleTimer = null;
    }
    if (!homeAnimStage) return;
    homeAnimStage.classList.remove('is-playing');
    homeAnimStage.classList.add('is-settled');
  }

  function startHomeGatherAnimation() {
    if (!homeAnimStage || hasTriggeredHomeAnim) return;
    hasTriggeredHomeAnim = true;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      settleHomeAnimation();
      return;
    }

    const animImages = Array.from(homeAnimStage.querySelectorAll('img'));
    const decodePromises = animImages.map((img) => {
      if (img.complete && img.naturalWidth > 0) return Promise.resolve();
      if (typeof img.decode === 'function') {
        return img.decode().catch(() => {});
      }
      return new Promise((resolve) => {
        img.addEventListener('load', resolve, { once: true });
        img.addEventListener('error', resolve, { once: true });
      });
    });

    const timeoutPromise = new Promise((resolve) => window.setTimeout(resolve, 350));

    Promise.race([Promise.all(decodePromises), timeoutPromise]).then(() => {
      if (sitePage.dataset.view !== 'home') {
        settleHomeAnimation();
        return;
      }

      window.requestAnimationFrame(() => {
        homeAnimStage.classList.remove('is-settled');
        void homeAnimStage.offsetWidth;
        homeAnimStage.classList.add('is-playing');

        homeAnimSettleTimer = window.setTimeout(() => {
          settleHomeAnimation();
        }, HOME_ANIM_DURATION_MS + 60);
      });
    });
  }

  // Trigger once the user scrolls and the inde:go logo reaches the lower third of the viewport (1/3 from bottom)
  // On mobile (<= 768px), the hero is immediately centered above the fold, so trigger automatically on entry.
  function checkHomeLogoScrollTrigger() {
    if (hasTriggeredHomeAnim || sitePage.dataset.view !== 'home' || !homeLogoWrap) return;
    if (window.innerWidth <= 768) {
      startHomeGatherAnimation();
      return;
    }
    if (window.scrollY <= 4) return;

    const rect = homeLogoWrap.getBoundingClientRect();
    const logoCenterY = rect.top + rect.height / 2;
    const triggerLineY = window.innerHeight * (2 / 3);

    if (logoCenterY <= triggerLineY && rect.bottom > 0) {
      startHomeGatherAnimation();
    }
  }

  function setMenuOpen(isOpen) {
    shell.dataset.open = String(isOpen);
    dropdown.hidden = !isOpen;
    if (isOpen) {
      cancelActiveDragImmediate();
      setHoveredEntry(null);
    }
    toggleBtn.setAttribute('aria-expanded', String(isOpen));
    toggleBtn.setAttribute(
      'aria-label',
      isOpen ? '카테고리 메뉴 닫기' : '카테고리 메뉴 열기'
    );
  }

  function resetAllCardPeeks() {
    hoverPeekCards.forEach((card) => {
      card.classList.remove('is-peeking');
      suppressedPeekCards.delete(card);
    });
  }

  function hideAllArchiveViews() {
    Object.values(archiveViews).forEach((view) => {
      view.el.hidden = true;
    });
  }

  function showHome(updateHash = true) {
    closeExplainModal(false);
    resetAllCardPeeks();
    sitePage.dataset.view = 'home';
    pageBg.src = 'assets/home-bg.png';
    homeView.hidden = false;
    hideAllArchiveViews();
    document.title = 'inde:go';
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });

    if (hasTriggeredHomeAnim) {
      settleHomeAnimation();
    } else if (window.innerWidth <= 768) {
      checkHomeLogoScrollTrigger();
    }

    if (updateHash && window.location.hash !== '' && window.location.hash !== '#home') {
      history.pushState(null, '', '#home');
    }
  }

  function setActiveYear(year) {
    currentYear = year;
    yearBtns.forEach((btn) => {
      const isSelected = btn.dataset.year === year;
      btn.classList.toggle('is-active', isSelected);
      btn.setAttribute('aria-pressed', String(isSelected));
    });
  }

  function showArchiveRoute(routeKey, updateHash = true) {
    const route = archiveViews[routeKey];
    if (!route) return;

    closeExplainModal(false);
    resetAllCardPeeks();
    cancelActiveDragImmediate();
    setHoveredEntry(null);
    hasTriggeredHomeAnim = true;
    settleHomeAnimation();
    setActiveYear('2026');

    sitePage.dataset.view = routeKey;
    pageBg.src = 'assets/archive-bg.png';
    homeView.hidden = true;
    Object.entries(archiveViews).forEach(([key, view]) => {
      view.el.hidden = key !== routeKey;
    });
    document.title = route.title;
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });

    if (updateHash && window.location.hash !== route.hash) {
      history.pushState(null, '', route.hash);
    }
  }

  function syncFromHash() {
    const hash = window.location.hash;
    if (!hash || hash === '#home' || hash === '#top') {
      showHome(false);
      return;
    }

    if (hash === '#archive/2026-1-1' || hash === '#2026_1_1') {
      showArchiveRoute('2026_1_1', false);
      return;
    }

    if (hash === '#archive/2026-1-2' || hash === '#2026_1_2') {
      showArchiveRoute('2026_1_2', false);
      return;
    }

    if (hash === '#archive/2026-s-1' || hash === '#2026_S_1') {
      showArchiveRoute('2026_S_1', false);
      return;
    }

    if (hash === '#archive/2026-2-1' || hash === '#2026_2_1') {
      showArchiveRoute('2026_2_1', false);
      return;
    }

    if (hash === '#archive/2026-2-2' || hash === '#2026_2_2') {
      showArchiveRoute('2026_2_2', false);
      return;
    }

    showHome(false);
  }

  // 2026_1_1 seamless infinite-loop 1-up carousel (4 real slides, 1 clone on each side)
  // Track layout: [4, 1, 2, 3, 4, 1] -> indices 1..4 are real slides 1..4
  const STUDY_SLIDE_COUNT = 4;
  let studyTrackIndex = 1;
  let isStudySliding = false;
  let studyFallbackTimer = null;

  function setStudyTrackPosition(index, animate) {
    if (!studyCarouselTrack) return;
    studyTrackIndex = index;
    if (animate) {
      studyCarouselTrack.classList.add('is-animating');
    } else {
      studyCarouselTrack.classList.remove('is-animating');
    }
    studyCarouselTrack.style.transform = `translate3d(calc(${-index} * (100% + var(--study-slide-gap))), 0, 0)`;
    if (studyCarousel) {
      const normalized = ((index - 1) % STUDY_SLIDE_COUNT + STUDY_SLIDE_COUNT) % STUDY_SLIDE_COUNT;
      studyCarousel.dataset.activeSlide = String(normalized + 1);
    }
  }

  function finishStudySlide() {
    if (studyFallbackTimer) {
      window.clearTimeout(studyFallbackTimer);
      studyFallbackTimer = null;
    }
    if (studyTrackIndex < 1) {
      setStudyTrackPosition(studyTrackIndex + STUDY_SLIDE_COUNT, false);
      if (studyCarouselTrack) void studyCarouselTrack.offsetWidth;
    } else if (studyTrackIndex > STUDY_SLIDE_COUNT) {
      setStudyTrackPosition(studyTrackIndex - STUDY_SLIDE_COUNT, false);
      if (studyCarouselTrack) void studyCarouselTrack.offsetWidth;
    }
    isStudySliding = false;
  }

  function stepStudyCarousel(delta) {
    if (!studyCarouselTrack) return;
    if (isStudySliding) {
      finishStudySlide();
    }
    isStudySliding = true;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const nextIndex = studyTrackIndex + delta;

    if (prefersReducedMotion) {
      setStudyTrackPosition(nextIndex, false);
      finishStudySlide();
      return;
    }

    setStudyTrackPosition(nextIndex, true);
    studyFallbackTimer = window.setTimeout(finishStudySlide, 430);
  }

  if (studyCarouselTrack) {
    setStudyTrackPosition(1, false);
    studyCarouselTrack.addEventListener('transitionend', (event) => {
      if (event.target !== studyCarouselTrack || event.propertyName !== 'transform') return;
      finishStudySlide();
    });
  }

  if (studyPrevBtn) {
    studyPrevBtn.addEventListener('click', () => stepStudyCarousel(-1));
  }

  if (studyNextBtn) {
    studyNextBtn.addEventListener('click', () => stepStudyCarousel(1));
  }

  if (studyCarousel) {
    studyCarousel.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepStudyCarousel(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepStudyCarousel(1);
      }
    });
  }

  // Reusable seamless infinite-loop carousel (2-up on desktop >768px, 1-up on mobile <=768px)
  const mobileViewportMedia = window.matchMedia('(max-width: 768px)');
  const responsiveTwoUpCarousels = [];

  function initTwoUpCarousel({ carouselEl, trackEl, prevBtn, nextBtn, slideCount }) {
    if (!trackEl) return;
    const leadingClones = 2;
    let trackIndex = leadingClones;
    let isSliding = false;
    let fallbackTimer = null;

    function setTrackPosition(index, animate) {
      trackIndex = index;
      if (animate) {
        trackEl.classList.add('is-animating');
      } else {
        trackEl.classList.remove('is-animating');
      }
      if (mobileViewportMedia.matches) {
        trackEl.style.transform = `translate3d(calc(${-index} * (100% + var(--workshop-slide-gap))), 0, 0)`;
      } else {
        trackEl.style.transform = `translate3d(calc(${-index} * (50% + var(--workshop-slide-gap) / 2)), 0, 0)`;
      }
      if (carouselEl) {
        const normalized = ((index - leadingClones) % slideCount + slideCount) % slideCount;
        carouselEl.dataset.activeSlide = String(normalized + 1);
      }
    }

    function finishSlide() {
      if (fallbackTimer) {
        window.clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      if (trackIndex < leadingClones) {
        setTrackPosition(trackIndex + slideCount, false);
        void trackEl.offsetWidth;
      } else if (trackIndex >= leadingClones + slideCount) {
        setTrackPosition(trackIndex - slideCount, false);
        void trackEl.offsetWidth;
      }
      isSliding = false;
    }

    function step(delta) {
      if (isSliding) {
        finishSlide();
      }
      isSliding = true;
      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const nextIndex = trackIndex + delta;

      if (prefersReducedMotion) {
        setTrackPosition(nextIndex, false);
        finishSlide();
        return;
      }

      setTrackPosition(nextIndex, true);
      fallbackTimer = window.setTimeout(finishSlide, 430);
    }

    setTrackPosition(leadingClones, false);
    responsiveTwoUpCarousels.push(() => setTrackPosition(trackIndex, false));

    trackEl.addEventListener('transitionend', (event) => {
      if (event.target !== trackEl || event.propertyName !== 'transform') return;
      finishSlide();
    });

    if (prevBtn) {
      prevBtn.addEventListener('click', () => step(-1));
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', () => step(1));
    }
    if (carouselEl) {
      carouselEl.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          step(-1);
        } else if (event.key === 'ArrowRight') {
          event.preventDefault();
          step(1);
        }
      });
    }
  }

  mobileViewportMedia.addEventListener('change', () => {
    responsiveTwoUpCarousels.forEach((sync) => sync());
    animEntries.forEach((entry) => {
      entry.alphaData = null;
    });
  });

  // 2026_S_1 (6 slides) & 2026_2_1 (7 slides) 2-up infinite carousels
  initTwoUpCarousel({
    carouselEl: workshopCarousel,
    trackEl: workshopCarouselTrack,
    prevBtn: workshopPrevBtn,
    nextBtn: workshopNextBtn,
    slideCount: 6,
  });

  initTwoUpCarousel({
    carouselEl: designStudyCarousel,
    trackEl: designStudyCarouselTrack,
    prevBtn: designStudyPrevBtn,
    nextBtn: designStudyNextBtn,
    slideCount: 7,
  });

  // ExplainPage modal decks (2026_S_1 weeks 1..5 portrait + 2026_1_1 study-1 paper board)
  const EXPLAIN_DECKS = {
    '1': {
      layout: 'portrait',
      title: '1주차 활동 — 최애 해부하기',
      slides: [
        'assets/workshop-w1-1.png',
        'assets/workshop-w1-2.png',
        'assets/workshop-w1-3.png',
      ],
    },
    '2': {
      layout: 'portrait',
      title: '2주차 활동 — 마이크로 도둑질',
      slides: [
        'assets/workshop-w2-1.png',
        'assets/workshop-w2-2.png',
        'assets/workshop-w2-3.png',
        'assets/workshop-w2-4.png',
      ],
    },
    '3': {
      layout: 'portrait',
      title: '3주차 활동 — 나만의 도둑질 기준 세우기',
      slides: [
        'assets/workshop-w3-1.png',
        'assets/workshop-w3-2.png',
        'assets/workshop-w3-3.png',
        'assets/workshop-w3-4.png',
      ],
    },
    '4': {
      layout: 'portrait',
      title: '4주차 활동 — 레퍼런스 훔쳐보기',
      slides: [
        'assets/workshop-w4-1.png',
        'assets/workshop-w4-2.png',
        'assets/workshop-w4-3.png',
      ],
    },
    '5': {
      layout: 'portrait',
      title: '5주차 활동 — 레퍼런스 폴더 정리하기',
      slides: [
        'assets/workshop-w5-1.png',
        'assets/workshop-w5-2.png',
        'assets/workshop-w5-3.png',
      ],
    },
    'study-1': {
      layout: 'board',
      title: '이지원 — 한지 탐구 기록',
      slides: [
        {
          heading: '한지 탐구 기록 (1)',
          src: 'assets/study-e1-1.png',
          left: 140,
          top: 255.5,
          width: 758,
          height: 238,
        },
        {
          heading: '한지 탐구 기록 (2)',
          src: 'assets/study-e1-2.png',
          left: 37,
          top: 198.25,
          width: 964,
          height: 351,
        },
        {
          heading: '한지 탐구 기록 (3)',
          src: 'assets/study-e1-3.png',
          left: -1,
          top: 155.25,
          width: 1040,
          height: 510,
        },
      ],
    },
  };

  let activeExplainDeckKey = null;
  let activeExplainSlideIndex = 0;
  let explainTriggerEl = null;

  function updateExplainModalScale() {
    if (!workshopExplainStage || !workshopExplainOverlay || workshopExplainOverlay.hidden) return;
    if (window.innerWidth <= 768) {
      workshopExplainStage.style.setProperty('--explain-scale', '1');
      return;
    }
    const pad = 48;
    const availW = Math.max(240, window.innerWidth - pad);
    const availH = Math.max(240, window.innerHeight - pad);
    const isBoard = workshopExplainOverlay.dataset.layout === 'board';
    const stageW = isBoard ? 1236 : 758;
    const scale = Math.min(1, availW / stageW, availH / 750);
    workshopExplainStage.style.setProperty('--explain-scale', scale.toFixed(4));
  }

  function renderExplainSlide() {
    if (!activeExplainDeckKey || !workshopExplainOverlay) return;
    const deck = EXPLAIN_DECKS[activeExplainDeckKey];
    if (!deck || !deck.slides.length) return;
    const total = deck.slides.length;
    const idx = ((activeExplainSlideIndex % total) + total) % total;
    activeExplainSlideIndex = idx;
    const slide = deck.slides[idx];

    workshopExplainOverlay.dataset.layout = deck.layout;
    workshopExplainOverlay.dataset.week = activeExplainDeckKey;
    workshopExplainOverlay.dataset.slide = String(idx + 1);

    if (deck.layout === 'board' && explainBoardCard && explainBoardTitle && explainBoardMedia && explainBoardImg) {
      if (workshopExplainImg) workshopExplainImg.hidden = true;
      explainBoardCard.hidden = false;
      explainBoardTitle.textContent = slide.heading;
      explainBoardMedia.style.left = `${slide.left}px`;
      explainBoardMedia.style.top = `${slide.top}px`;
      explainBoardMedia.style.width = `${slide.width}px`;
      explainBoardMedia.style.height = `${slide.height}px`;
      explainBoardImg.src = slide.src;
      explainBoardImg.alt = `${slide.heading} (${idx + 1}/${total})`;
    } else if (workshopExplainImg) {
      if (explainBoardCard) explainBoardCard.hidden = true;
      workshopExplainImg.hidden = false;
      workshopExplainImg.src = slide;
      workshopExplainImg.alt = `${deck.title} (${idx + 1}/${total})`;
    }
  }

  function openExplainModal(deckKey, triggerEl) {
    const deck = EXPLAIN_DECKS[deckKey];
    if (!deck || !workshopExplainOverlay) return;

    setMenuOpen(false);
    activeExplainDeckKey = deckKey;
    activeExplainSlideIndex = 0;
    explainTriggerEl = triggerEl || null;

    workshopExplainOverlay.setAttribute('aria-label', deck.title);
    renderExplainSlide();

    // Preload sibling slides of this deck for crisp switching
    deck.slides.forEach((slide) => {
      const preload = new Image();
      preload.src = typeof slide === 'string' ? slide : slide.src;
    });

    workshopExplainOverlay.hidden = false;
    document.body.classList.add('modal-open');
    updateExplainModalScale();

    if (explainNextBtn) {
      explainNextBtn.focus({ preventScroll: true });
    }
  }

  function closeExplainModal(restoreFocus = true) {
    if (!workshopExplainOverlay || workshopExplainOverlay.hidden) return;
    workshopExplainOverlay.hidden = true;
    document.body.classList.remove('modal-open');
    activeExplainDeckKey = null;
    activeExplainSlideIndex = 0;
    if (restoreFocus && explainTriggerEl && typeof explainTriggerEl.focus === 'function') {
      explainTriggerEl.focus();
    }
    explainTriggerEl = null;
  }

  function stepExplainSlide(delta) {
    if (!activeExplainDeckKey || !workshopExplainOverlay || workshopExplainOverlay.hidden) return;
    activeExplainSlideIndex += delta;
    renderExplainSlide();
  }

  if (explainPrevBtn) {
    explainPrevBtn.addEventListener('click', () => stepExplainSlide(-1));
  }

  if (explainNextBtn) {
    explainNextBtn.addEventListener('click', () => stepExplainSlide(1));
  }

  if (workshopExplainOverlay) {
    workshopExplainOverlay.addEventListener('click', (event) => {
      if (event.target === workshopExplainOverlay || event.target === workshopExplainStage) {
        closeExplainModal(true);
      }
    });
  }

  const explainDeckCards = Array.from(document.querySelectorAll('[data-explain-week], [data-explain-deck]'));
  explainDeckCards.forEach((card) => {
    card.addEventListener('click', () => {
      const deckKey = card.dataset.explainDeck || card.dataset.explainWeek;
      if (deckKey) {
        openExplainModal(deckKey, card);
      }
    });
  });

  // Only the Category button toggles the header dropdown
  toggleBtn.addEventListener('click', () => {
    const isOpen = shell.dataset.open === 'true';
    setMenuOpen(!isOpen);
  });

  // Close button inside expanded Header2
  closeBtn.addEventListener('click', () => setMenuOpen(false));

  // Center Header text and right Header logo both return to Home
  if (titleLink) {
    titleLink.addEventListener('click', (event) => {
      event.preventDefault();
      showHome(true);
    });
  }

  logoLink.addEventListener('click', (event) => {
    event.preventDefault();
    showHome(true);
  });

  // Year buttons (2026 / 2027) inside expanded Header2
  yearBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextYear = btn.dataset.year || '2026';
      setActiveYear(nextYear);
    });
  });

  // Category links: only 1학기 정규 활동 (2026_1_1) and 단기 활동 (2026_1_2) navigate;
  // other items retain hover/click feel without navigating.
  categoryLinks.forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      const routeKey = link.dataset.route;
      if (!routeKey) return;
      showArchiveRoute(routeKey, true);
    });
  });

  // Hover peek animation for 2026_1_2 Select Buttons (HoverAni(1..4))
  // Photos slide up on hover and slide back into the folder on leave or click.
  hoverPeekCards.forEach((card) => {
    card.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'touch') return;
      if (suppressedPeekCards.has(card)) return;
      card.classList.add('is-peeking');
    });

    card.addEventListener('pointerleave', () => {
      card.classList.remove('is-peeking');
      suppressedPeekCards.delete(card);
    });

    card.addEventListener('click', () => {
      card.classList.remove('is-peeking');
      suppressedPeekCards.add(card);
    });
  });

  // Scroll listener for logo trigger + keep dragged cutout synced if user scrolls while holding
  window.addEventListener(
    'scroll',
    () => {
      checkHomeLogoScrollTrigger();
      if (dragState.active && dragState.entry) {
        const currentPageX = dragState.lastClientX + window.scrollX;
        const currentPageY = dragState.lastClientY + window.scrollY;
        const rawDx = dragState.originDx + (currentPageX - dragState.startPageX);
        const rawDy = dragState.originDy + (currentPageY - dragState.startPageY);
        const clamped = clampDragOffset(dragState.entry, rawDx, rawDy);
        applyEntryOffset(dragState.entry, clamped.dx, clamped.dy);
      }
    },
    { passive: true }
  );

  // Pointer interactions: silhouette hover wiggle + drag-and-drop anywhere on Home
  window.addEventListener('pointerdown', (event) => {
    // Primary button only for mouse
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (dragState.active) return;

    const hitEntry = hitTestHomeObject(event.clientX, event.clientY);
    if (!hitEntry) return;

    event.preventDefault();
    startDraggingEntry(hitEntry, event);
  });

  window.addEventListener(
    'pointermove',
    (event) => {
      if (dragState.active) {
        if (event.pointerId !== dragState.pointerId) return;
        updateDragPosition(event);
        return;
      }

      if (event.pointerType && event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
      setHoveredEntry(hitTestHomeObject(event.clientX, event.clientY));
    },
    { passive: true }
  );

  window.addEventListener('pointerup', (event) => {
    if (!dragState.active || event.pointerId !== dragState.pointerId) return;
    finishDraggingEntry(event.clientX, event.clientY);
  });

  window.addEventListener('pointercancel', (event) => {
    if (!dragState.active || event.pointerId !== dragState.pointerId) return;
    finishDraggingEntry();
  });

  document.addEventListener('pointerleave', () => {
    if (!dragState.active) {
      setHoveredEntry(null);
    }
  });

  // Close header dropdown when clicking outside
  document.addEventListener('click', (event) => {
    if (shell.dataset.open !== 'true') return;
    if (!shell.contains(event.target)) {
      setMenuOpen(false);
    }
  });

  // Keyboard shortcuts: modal navigation/close & header dropdown Escape
  document.addEventListener('keydown', (event) => {
    if (workshopExplainOverlay && !workshopExplainOverlay.hidden) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeExplainModal(true);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepExplainSlide(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepExplainSlide(1);
      }
      return;
    }

    if (event.key === 'Escape' && shell.dataset.open === 'true') {
      setMenuOpen(false);
      toggleBtn.focus();
    }
  });

  window.addEventListener('resize', () => {
    checkHomeLogoScrollTrigger();
    updateExplainModalScale();
  });

  window.addEventListener('hashchange', syncFromHash);
  syncFromHash();
})();
