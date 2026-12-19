/**
 * Atelier Frame — Responsive Image Gallery Logic
 *
 * HOW TO REPLACE SAMPLE IMAGES WITH YOUR OWN:
 * 1. Put your image files inside a local folder (for example: "images/my-photo.jpg")
 *    or copy a direct web image URL (for example: "https://example.com/photo.jpg").
 * 2. Update the `src` property in each object inside `GALLERY_IMAGES` below.
 * 3. Update `title`, `category`, `categoryLabel`, `meta`, and `alt` to match your photos.
 * 4. To add a new category, add a matching <button data-category="your-category">
 *    in index.html and use the exact same category string below.
 */
const GALLERY_IMAGES = [
  {
    id: 1,
    src: "https://commons.wikimedia.org/wiki/Special:FilePath/Guggenheim_Museum-_New_York_City_(17207156426).jpg?width=1000",
    localSrc: "src/assets/images/arch_concrete_pavilion_1797424403914.jpg",
    title: "Curved Museum Facade",
    category: "architecture",
    categoryLabel: "Architecture",
    meta: "35mm · f/8 · Architecture",
    alt: "Sculptural curved concrete museum facade against a bright daylight sky"
  },
  {
    id: 2,
    src: "https://commons.wikimedia.org/wiki/Special:FilePath/Sognefjord,_Norway.jpg?width=1000",
    localSrc: "src/assets/images/nature_misty_fjords_1797424404912.jpg",
    title: "Dawn Over the Fjord",
    category: "nature",
    categoryLabel: "Nature",
    meta: "50mm · f/11 · Landscape",
    alt: "Mountain fjord in Norway with calm reflective water and steep cliffs"
  },
  {
    id: 3,
    src: "https://commons.wikimedia.org/wiki/Special:FilePath/Potter_at_work.jpg?width=1000",
    localSrc: "src/assets/images/portrait_ceramic_artisan_1797424404850.jpg",
    title: "Clay Workshop Study",
    category: "portraits",
    categoryLabel: "Portraits",
    meta: "50mm · f/2.8 · Documentary",
    alt: "Ceramic artisan shaping clay by hand in a traditional pottery workshop"
  },
  {
    id: 4,
    src: "https://commons.wikimedia.org/wiki/Special:FilePath/British_Museum_Great_Court_roof.jpg?width=1000",
    localSrc: "src/assets/images/arch_glass_atrium_1797424402919.jpg",
    title: "Glass & Steel Atrium",
    category: "architecture",
    categoryLabel: "Architecture",
    meta: "24mm · f/8 · Architecture",
    alt: "Geometric glass and steel roof vaulting above a bright museum courtyard"
  },
  {
    id: 5,
    src: "https://commons.wikimedia.org/wiki/Special:FilePath/Great_Sand_Dunes_National_Park_and_Preserve,_United_States_(Unsplash).jpg?width=1000",
    localSrc: "src/assets/images/nature_desert_dunes_1797424404799.jpg",
    title: "Windswept Sand Dunes",
    category: "nature",
    categoryLabel: "Nature",
    meta: "70mm · f/9 · Landscape",
    alt: "Golden desert sand dunes with crisp sunlit ridges and mountain peaks behind"
  },
  {
    id: 6,
    src: "https://commons.wikimedia.org/wiki/Special:FilePath/Rain_Umbrella_01.JPG?width=1000",
    localSrc: "src/assets/images/portrait_street_rain_1797424403620.jpg",
    title: "Rainy Street Crossing",
    category: "portraits",
    categoryLabel: "Portraits",
    meta: "35mm · f/2 · Street",
    alt: "Pedestrian walking with an umbrella along a rain-slicked city street"
  }
];

// DOM element references
const galleryGrid = document.getElementById("gallery-grid");
const galleryCount = document.getElementById("gallery-count");
const filterButtons = document.querySelectorAll(".filter-btn");
const slideshowButton = document.getElementById("slideshow-btn");

const lightbox = document.getElementById("lightbox");
const lightboxImg = document.getElementById("lightbox-img");
const lightboxTitle = document.getElementById("lightbox-title");
const lightboxMeta = document.getElementById("lightbox-meta");
const lightboxCounter = document.getElementById("lightbox-counter");
const lightboxCloseBtn = document.getElementById("lightbox-close");
const lightboxPrevBtn = document.getElementById("lightbox-prev");
const lightboxNextBtn = document.getElementById("lightbox-next");

// Active state
let activeCategory = "all";
let filteredImages = [...GALLERY_IMAGES];
let currentLightboxIndex = 0;
let lastFocusedTrigger = null;

/**
 * Generate a self-contained SVG data URL as a last-resort offline fallback
 * so an image never appears broken even with no internet connection.
 */
function createOfflineFallbackDataUrl(item) {
  const palettes = {
    architecture: ["#262a33", "#495264", "#d6c3a5"],
    nature: ["#1d3238", "#3f626a", "#d9a973"],
    portraits: ["#2b2420", "#59483e", "#d49b6a"]
  };
  const [bgTop, bgMid, accent] = palettes[item.category] || palettes.architecture;
  const safeTitle = item.title.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const safeLabel = item.categoryLabel.replace(/&/g, "&amp;").replace(/</g, "&lt;");

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${bgTop}" />
          <stop offset="65%" stop-color="${bgMid}" />
          <stop offset="100%" stop-color="${accent}" />
        </linearGradient>
      </defs>
      <rect width="800" height="600" fill="url(#sky)" />
      <circle cx="620" cy="150" r="56" fill="#ffffff" fill-opacity="0.16" />
      <path d="M0 440 Q220 350 420 420 T800 390 L800 600 L0 600 Z" fill="#141416" fill-opacity="0.45" />
      <path d="M0 490 Q260 440 520 500 T800 470 L800 600 L0 600 Z" fill="#141416" fill-opacity="0.72" />
      <text x="48" y="520" fill="#ffffff" font-family="Georgia, serif" font-size="30">${safeTitle}</text>
      <text x="48" y="555" fill="#ffffff" fill-opacity="0.75" font-family="sans-serif" font-size="16">${safeLabel}</text>
    </svg>
  `.trim();

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

/**
 * Load an image cleanly, falling back to local or inline artwork only if needed.
 */
function attachResilientImage(imgElement, item) {
  let step = 0;

  imgElement.referrerPolicy = "no-referrer";
  imgElement.alt = item.alt;
  imgElement.src = item.src;

  imgElement.onerror = () => {
    if (step === 0 && item.localSrc) {
      step = 1;
      imgElement.src = item.localSrc;
    } else if (step <= 1) {
      step = 2;
      imgElement.onerror = null;
      imgElement.src = createOfflineFallbackDataUrl(item);
    }
  };
}

/**
 * Render the gallery grid based on the currently selected category.
 */
function renderGallery(category) {
  activeCategory = category;
  filteredImages =
    activeCategory === "all"
      ? [...GALLERY_IMAGES]
      : GALLERY_IMAGES.filter((item) => item.category === activeCategory);

  galleryGrid.innerHTML = "";

  filteredImages.forEach((item, index) => {
    const card = document.createElement("article");
    card.className = "gallery-card";

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "gallery-trigger";
    trigger.setAttribute("aria-label", `Open ${item.title} in lightbox`);

    const img = document.createElement("img");
    img.className = "gallery-img";
    img.loading = "lazy";
    attachResilientImage(img, item);

    const scrim = document.createElement("div");
    scrim.className = "gallery-scrim";
    scrim.innerHTML = `<span class="scrim-action">View photograph</span>`;

    trigger.appendChild(img);
    trigger.appendChild(scrim);
    trigger.addEventListener("click", () => openLightbox(index, trigger));

    const info = document.createElement("div");
    info.className = "card-info";

    const title = document.createElement("h2");
    title.className = "card-title";
    title.textContent = item.title;

    const meta = document.createElement("p");
    meta.className = "card-meta";
    meta.textContent = `${item.categoryLabel} · ${item.meta}`;

    info.appendChild(title);
    info.appendChild(meta);

    card.appendChild(trigger);
    card.appendChild(info);
    galleryGrid.appendChild(card);
  });

  const total = filteredImages.length;
  const noun = total === 1 ? "photograph" : "photographs";
  galleryCount.textContent = `Showing ${total} ${noun}`;
}

/**
 * Update the lightbox image, caption, and counter for the active index.
 */
function updateLightboxContent() {
  const item = filteredImages[currentLightboxIndex];
  if (!item) return;

  attachResilientImage(lightboxImg, item);
  lightboxTitle.textContent = item.title;
  lightboxMeta.textContent = `${item.categoryLabel} · ${item.meta}`;

  const currentNumber = String(currentLightboxIndex + 1).padStart(2, "0");
  const totalNumber = String(filteredImages.length).padStart(2, "0");
  lightboxCounter.textContent = `${currentNumber} / ${totalNumber}`;
}

/**
 * Open the lightbox on the chosen image index.
 */
function openLightbox(index, triggerElement = null) {
  if (filteredImages.length === 0) return;

  lastFocusedTrigger = triggerElement || document.activeElement;
  currentLightboxIndex = index;
  updateLightboxContent();

  lightbox.classList.add("is-open");
  lightbox.setAttribute("aria-hidden", "false");
  document.body.classList.add("lightbox-open");

  lightboxCloseBtn.focus();
}

/**
 * Close the lightbox and return focus to the element that opened it.
 */
function closeLightbox() {
  if (!lightbox.classList.contains("is-open")) return;

  lightbox.classList.remove("is-open");
  lightbox.setAttribute("aria-hidden", "true");
  document.body.classList.remove("lightbox-open");

  if (lastFocusedTrigger && typeof lastFocusedTrigger.focus === "function") {
    lastFocusedTrigger.focus();
  }
}

/**
 * Move to the next or previous photograph inside the current filtered list.
 */
function stepLightbox(direction) {
  if (filteredImages.length === 0) return;
  currentLightboxIndex =
    (currentLightboxIndex + direction + filteredImages.length) % filteredImages.length;
  updateLightboxContent();
}

// Category filter button clicks
filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    filterButtons.forEach((btn) => {
      btn.classList.remove("is-active");
      btn.setAttribute("aria-pressed", "false");
    });

    button.classList.add("is-active");
    button.setAttribute("aria-pressed", "true");
    renderGallery(button.dataset.category || "all");
  });
});

// Header "Start Slideshow" button opens the first visible image
slideshowButton.addEventListener("click", () => {
  openLightbox(0, slideshowButton);
});

// Lightbox button & backdrop interactions
lightboxCloseBtn.addEventListener("click", closeLightbox);
lightboxPrevBtn.addEventListener("click", () => stepLightbox(-1));
lightboxNextBtn.addEventListener("click", () => stepLightbox(1));

lightbox.addEventListener("click", (event) => {
  if (event.target instanceof HTMLElement && event.target.dataset.close === "true") {
    closeLightbox();
  }
});

// Keyboard support: Escape to close, ArrowLeft / ArrowRight to navigate
document.addEventListener("keydown", (event) => {
  if (!lightbox.classList.contains("is-open")) return;

  if (event.key === "Escape") {
    closeLightbox();
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    stepLightbox(1);
  } else if (event.key === "ArrowLeft") {
    event.preventDefault();
    stepLightbox(-1);
  }
});

// Initialize the gallery on first load
renderGallery("all");