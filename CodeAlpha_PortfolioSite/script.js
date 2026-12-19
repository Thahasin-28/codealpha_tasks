// Personal Portfolio Script (Vanilla JavaScript)

document.addEventListener("DOMContentLoaded", () => {
  // Enable reveal styles only when JavaScript is active
  document.documentElement.classList.add("js-enabled");

  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  // -------------------------------------------------------------------------
  // 1. Update Footer Year Automatically
  // -------------------------------------------------------------------------
  const yearEl = document.getElementById("current-year");
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  // -------------------------------------------------------------------------
  // 2. Mobile Navigation Menu Toggle
  // -------------------------------------------------------------------------
  const menuToggle = document.getElementById("menu-toggle");
  const mobileMenu = document.getElementById("mobile-menu");

  function closeMobileMenu() {
    if (!menuToggle || !mobileMenu) return;
    menuToggle.setAttribute("aria-expanded", "false");
    mobileMenu.hidden = true;
  }

  if (menuToggle && mobileMenu) {
    menuToggle.addEventListener("click", () => {
      const isExpanded = menuToggle.getAttribute("aria-expanded") === "true";
      menuToggle.setAttribute("aria-expanded", String(!isExpanded));
      mobileMenu.hidden = isExpanded;
    });

    // Close mobile menu when resizing back to desktop
    window.addEventListener("resize", () => {
      if (window.innerWidth >= 768) {
        closeMobileMenu();
      }
    });
  }

  // -------------------------------------------------------------------------
  // 3. Smooth Scrolling for In-Page Navigation Links
  // -------------------------------------------------------------------------
  const anchorLinks = document.querySelectorAll('a[href^="#"]');

  anchorLinks.forEach((link) => {
    link.addEventListener("click", (event) => {
      const targetId = link.getAttribute("href");
      if (!targetId || targetId === "#") return;

      // Let placeholder links trigger the helpful guidance banner instead
      if (targetId.startsWith("#placeholder-")) return;

      const targetElement = document.querySelector(targetId);
      if (!targetElement) return;

      event.preventDefault();
      closeMobileMenu();

      targetElement.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "start",
      });

      // Update the URL hash without jumping
      if (history.pushState) {
        history.pushState(null, "", targetId);
      }
    });
  });

  // -------------------------------------------------------------------------
  // 4. Highlight Active Navigation Link on Scroll
  // -------------------------------------------------------------------------
  const navLinks = document.querySelectorAll(".nav-link");
  const sections = document.querySelectorAll("main section[id]");

  function updateActiveNav() {
    const scrollPosition = window.scrollY + 140;

    let currentSectionId = "";
    sections.forEach((section) => {
      if (section.offsetTop <= scrollPosition) {
        currentSectionId = section.id;
      }
    });

    navLinks.forEach((navLink) => {
      const href = navLink.getAttribute("href");
      if (href === `#${currentSectionId}`) {
        navLink.classList.add("is-active");
      } else {
        navLink.classList.remove("is-active");
      }
    });
  }

  window.addEventListener("scroll", updateActiveNav, { passive: true });
  updateActiveNav();

  // -------------------------------------------------------------------------
  // 5. Subtle Entrance Animations Using IntersectionObserver
  // -------------------------------------------------------------------------
  const revealElements = document.querySelectorAll("[data-reveal]");

  if (prefersReducedMotion || !("IntersectionObserver" in window)) {
    revealElements.forEach((el) => el.classList.add("is-visible"));
  } else {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.12,
        rootMargin: "0px 0px -30px 0px",
      }
    );

    revealElements.forEach((el) => revealObserver.observe(el));
  }

  // -------------------------------------------------------------------------
  // 6. Status Banner Helpers (for Copy Email & Uncustomized Placeholders)
  // -------------------------------------------------------------------------
  const statusBanner = document.getElementById("status-banner");
  const statusBannerText = document.getElementById("status-banner-text");
  const statusBannerClose = document.getElementById("status-banner-close");
  let bannerTimerId = null;

  function showStatusBanner(message) {
    if (!statusBanner || !statusBannerText) return;
    statusBannerText.textContent = message;
    statusBanner.hidden = false;

    if (bannerTimerId) {
      clearTimeout(bannerTimerId);
    }
    bannerTimerId = setTimeout(() => {
      statusBanner.hidden = true;
    }, 5000);
  }

  if (statusBannerClose && statusBanner) {
    statusBannerClose.addEventListener("click", () => {
      statusBanner.hidden = true;
    });
  }

  // Helpful notice if a placeholder link hasn't been replaced yet
  const placeholderLinks = document.querySelectorAll('a[data-placeholder="true"]');
  placeholderLinks.forEach((link) => {
    link.addEventListener("click", (event) => {
      const href = link.getAttribute("href") || "";
      if (href.startsWith("#placeholder-")) {
        event.preventDefault();
        const label =
          link.getAttribute("data-placeholder-label") || "this link";
        showStatusBanner(
          `Placeholder clicked: update ${label} in index.html with your own URL or file.`
        );
      }
    });
  });

  // Copy email button in the Contact section
  const copyEmailBtn = document.getElementById("copy-email-btn");
  const contactEmailLink = document.getElementById("contact-email");

  if (copyEmailBtn && contactEmailLink) {
    copyEmailBtn.addEventListener("click", async () => {
      const emailText = contactEmailLink.textContent
        .replace(/^\[|\]$/g, "")
        .trim();

      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(emailText);
        }
        showStatusBanner(`Copied "${emailText}" to your clipboard.`);
      } catch {
        showStatusBanner(`Email address: ${emailText}`);
      }
    });
  }
});