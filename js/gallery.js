(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    initSidebar();
    initGallery();
  });

  /* ===========================
     Mobile Sidebar Navigation
     =========================== */

  function initSidebar() {
    const sidebar = document.getElementById('sidebar');
    const toggleBtn = document.getElementById('sidebar-toggle');
    const closeBtn = document.getElementById('sidebar-close');
    const overlay = document.getElementById('sidebar-overlay');

    if (!sidebar || !toggleBtn || !overlay) return;

    function openSidebar() {
      sidebar.classList.add('open');
      overlay.classList.add('active');
      toggleBtn.setAttribute('aria-expanded', 'true');
      if (closeBtn) closeBtn.focus();
    }

    function closeSidebar(restoreFocus) {
      if (!sidebar.classList.contains('open')) return;
      sidebar.classList.remove('open');
      overlay.classList.remove('active');
      toggleBtn.setAttribute('aria-expanded', 'false');
      if (restoreFocus) toggleBtn.focus();
    }

    toggleBtn.addEventListener('click', openSidebar);
    overlay.addEventListener('click', function () {
      closeSidebar(false);
    });

    if (closeBtn) {
      closeBtn.addEventListener('click', function () {
        closeSidebar(true);
      });
    }

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && sidebar.classList.contains('open')) {
        closeSidebar(true);
      }
    });

    window.addEventListener('resize', function () {
      if (window.innerWidth > 768) {
        closeSidebar(false);
      }
    });
  }

  /* ===========================
     Justified Gallery & Lightbox
     =========================== */

  function initGallery() {
    const container = document.querySelector('.gallery-grid');
    if (!container) return;

    const rawImages = Array.from(container.querySelectorAll('img'));
    if (rawImages.length === 0) {
      container.classList.add('loaded');
      return;
    }

    // Wrap each image once so resizes never clone or re-trigger image loads
    const items = rawImages.map(function (img, idx) {
      const caption = (img.getAttribute('data-caption') || img.getAttribute('alt') || '').trim();
      const wrapper = document.createElement('figure');
      wrapper.className = 'img-wrapper';
      wrapper.setAttribute('role', 'button');
      wrapper.setAttribute('tabindex', '0');
      wrapper.setAttribute('aria-label', caption ? 'View photograph: ' + caption : 'View photograph ' + (idx + 1));

      function markLoaded() {
        img.classList.add('is-loaded');
        wrapper.classList.add('is-loaded');
      }

      if (img.complete && img.naturalWidth > 0) {
        markLoaded();
      } else {
        img.addEventListener('load', markLoaded, { once: true });
        img.addEventListener('error', function () {
          wrapper.classList.add('is-loaded');
        }, { once: true });
      }

      wrapper.appendChild(img);

      if (caption) {
        const figcaption = document.createElement('figcaption');
        figcaption.className = 'img-caption';
        figcaption.textContent = caption;
        wrapper.appendChild(figcaption);
      }

      wrapper.addEventListener('click', function () {
        openLightbox(idx, wrapper, false);
      });

      wrapper.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openLightbox(idx, wrapper, true);
        }
      });

      return {
        img: img,
        wrapper: wrapper,
        url: img.getAttribute('src') || img.src,
        caption: caption
      };
    });

    function getAspect(img) {
      const w = parseFloat(img.getAttribute('width')) || img.naturalWidth || 4;
      const h = parseFloat(img.getAttribute('height')) || img.naturalHeight || 3;
      return w / h;
    }

    function getTargetRowHeight(containerWidth) {
      if (containerWidth < 480) return 240;
      if (containerWidth < 768) return 300;
      if (containerWidth < 1100) return 400;
      return 480;
    }

    function layout() {
      const containerWidth = container.clientWidth;
      if (containerWidth <= 0) return;

      const gap = window.innerWidth <= 768 ? 6 : 10;
      const targetRowHeight = getTargetRowHeight(containerWidth);
      const fragment = document.createDocumentFragment();

      let row = [];
      let rowAspectSum = 0;

      items.forEach(function (item, i) {
        const aspect = getAspect(item.img);
        row.push({ item: item, aspect: aspect });
        rowAspectSum += aspect;

        const totalGap = gap * (row.length - 1);
        const rowWidth = rowAspectSum * targetRowHeight + totalGap;
        const isLastItem = i === items.length - 1;

        if (rowWidth >= containerWidth || isLastItem) {
          const isCompleteRow = rowWidth >= containerWidth;
          const rowHeight = isCompleteRow
            ? (containerWidth - totalGap) / rowAspectSum
            : Math.min(targetRowHeight, (containerWidth - totalGap) / rowAspectSum);

          const rowDiv = document.createElement('div');
          rowDiv.className = 'gallery-row';

          let usedWidth = 0;
          row.forEach(function (entry, rowIdx) {
            const w = entry.item.wrapper;
            w.style.height = Math.round(rowHeight) + 'px';

            if (isCompleteRow && rowIdx === row.length - 1) {
              // Ensure exact right-edge justification without subpixel overflow
              w.style.width = Math.max(0, containerWidth - totalGap - usedWidth) + 'px';
            } else {
              const itemWidth = Math.round(rowHeight * entry.aspect);
              usedWidth += itemWidth;
              w.style.width = itemWidth + 'px';
            }

            rowDiv.appendChild(w);
          });

          fragment.appendChild(rowDiv);
          row = [];
          rowAspectSum = 0;
        }
      });

      container.textContent = '';
      container.appendChild(fragment);
      container.classList.add('loaded');
    }

    const allHaveDimensions = items.every(function (item) {
      return item.img.getAttribute('width') && item.img.getAttribute('height');
    });

    if (allHaveDimensions) {
      layout();
    } else {
      let settled = 0;
      function onSettle() {
        settled++;
        if (settled >= items.length) layout();
      }
      items.forEach(function (item) {
        if (item.img.complete) {
          settled++;
        } else {
          item.img.addEventListener('load', onSettle, { once: true });
          item.img.addEventListener('error', onSettle, { once: true });
        }
      });
      if (settled >= items.length) layout();
    }

    // Only re-layout when viewport width actually changes (avoids iOS URL-bar height jitter)
    let lastWidth = window.innerWidth;
    let resizeRaf = null;
    window.addEventListener('resize', function () {
      if (window.innerWidth !== lastWidth) {
        lastWidth = window.innerWidth;
        if (resizeRaf) cancelAnimationFrame(resizeRaf);
        resizeRaf = requestAnimationFrame(layout);
      }
    });

    /* ===========================
       Lightbox Controls
       =========================== */

    const expandedView = document.getElementById('expanded-view');
    const expandedStage = expandedView ? expandedView.querySelector('.expanded-stage') : null;
    const expandedImg = document.getElementById('expanded-img');
    const expandedCaption = document.getElementById('expanded-caption');
    const expandedCounter = document.getElementById('expanded-counter');
    const imgContainer = expandedView ? expandedView.querySelector('.expanded-img-container') : null;
    const prevBtn = document.getElementById('lightbox-prev');
    const nextBtn = document.getElementById('lightbox-next');
    const closeBtn = document.getElementById('lightbox-close');

    if (!expandedView || !expandedImg) return;

    if (items.length <= 1) {
      if (prevBtn) prevBtn.style.display = 'none';
      if (nextBtn) nextBtn.style.display = 'none';
    }

    let currentIndex = 0;
    let lastFocusedEl = null;
    let shouldRestoreFocus = false;
    let loadToken = 0;
    const preloadedUrls = new Set();

    function preloadIndex(index) {
      if (items.length <= 1) return;
      const wrapped = (index + items.length) % items.length;
      const url = items[wrapped].url;
      if (!url || preloadedUrls.has(url)) return;
      preloadedUrls.add(url);
      const loader = new Image();
      loader.src = url;
    }

    function formatCounter(index, total) {
      const padLen = String(total).length >= 2 ? String(total).length : 2;
      const current = String(index + 1).padStart(padLen, '0');
      const count = String(total).padStart(padLen, '0');
      return current + ' / ' + count;
    }

    function showImage(index) {
      currentIndex = (index + items.length) % items.length;
      const item = items[currentIndex];
      const token = ++loadToken;

      if (expandedCaption) {
        expandedCaption.textContent = item.caption;
      }
      if (expandedCounter) {
        expandedCounter.textContent = formatCounter(currentIndex, items.length);
      }

      expandedImg.alt = item.caption;

      // Avoid flicker if image is already cached
      const probe = new Image();
      probe.src = item.url;

      if (probe.complete && probe.naturalWidth > 0) {
        if (expandedStage) expandedStage.classList.remove('is-loading');
        expandedImg.src = item.url;
      } else {
        if (expandedStage) expandedStage.classList.add('is-loading');
        expandedImg.onload = function () {
          if (token !== loadToken) return;
          if (expandedStage) expandedStage.classList.remove('is-loading');
        };
        expandedImg.onerror = function () {
          if (token !== loadToken) return;
          if (expandedStage) expandedStage.classList.remove('is-loading');
        };
        expandedImg.src = item.url;
      }

      preloadIndex(currentIndex + 1);
      preloadIndex(currentIndex - 1);
    }

    function openLightbox(index, triggerEl, viaKeyboard) {
      lastFocusedEl = triggerEl || document.activeElement;
      shouldRestoreFocus = Boolean(viaKeyboard);
      showImage(index);
      expandedView.classList.add('active');
      expandedView.setAttribute('aria-hidden', 'false');
      document.body.classList.add('lightbox-open');
      if (viaKeyboard && closeBtn) closeBtn.focus();
    }

    function closeLightbox(viaKeyboard) {
      if (!expandedView.classList.contains('active')) return;
      loadToken++;
      expandedView.classList.remove('active');
      expandedView.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('lightbox-open');
      if (expandedStage) expandedStage.classList.remove('is-loading');
      if ((shouldRestoreFocus || viaKeyboard) && lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
        lastFocusedEl.focus({ preventScroll: true });
      }
      shouldRestoreFocus = false;
    }

    function prevImage(e) {
      if (e) e.stopPropagation();
      if (items.length <= 1) return;
      showImage(currentIndex - 1);
    }

    function nextImage(e) {
      if (e) e.stopPropagation();
      if (items.length <= 1) return;
      showImage(currentIndex + 1);
    }

    if (prevBtn) prevBtn.addEventListener('click', prevImage);
    if (nextBtn) nextBtn.addEventListener('click', nextImage);
    if (closeBtn) closeBtn.addEventListener('click', function () { closeLightbox(false); });

    // Click outside the image / metadata closes the viewer
    expandedView.addEventListener('click', function (e) {
      if (e.target === expandedView || e.target === imgContainer) {
        closeLightbox(false);
      }
    });

    document.addEventListener('keydown', function (e) {
      if (!expandedView.classList.contains('active')) return;
      if (e.key === 'ArrowLeft') {
        prevImage(e);
      } else if (e.key === 'ArrowRight') {
        nextImage(e);
      } else if (e.key === 'Escape') {
        closeLightbox(true);
      }
    });

    // Touch swipe navigation on mobile
    let touchStartX = 0;
    let touchStartY = 0;

    expandedView.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }, { passive: true });

    expandedView.addEventListener('touchend', function (e) {
      if (e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        if (dx < 0) nextImage();
        else prevImage();
      }
    }, { passive: true });
  }
})();
