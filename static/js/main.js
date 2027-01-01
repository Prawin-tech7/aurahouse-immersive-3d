const menuToggle = document.querySelector(".menu-toggle");
const navLinks = document.querySelector(".nav-links");

menuToggle?.addEventListener("click", () => {
  const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
  menuToggle.setAttribute("aria-expanded", String(!isOpen));
  menuToggle.setAttribute("aria-label", isOpen ? "Open navigation" : "Close navigation");
  navLinks?.classList.toggle("is-open", !isOpen);
});

navLinks?.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => {
    menuToggle?.setAttribute("aria-expanded", "false");
    menuToggle?.setAttribute("aria-label", "Open navigation");
    navLinks.classList.remove("is-open");
  });
});

const revealObserver = new IntersectionObserver((entries, observer) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    }
  });
}, { threshold: 0.14 });

document.querySelectorAll(".reveal").forEach((element) => revealObserver.observe(element));

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const cinematic = document.querySelector("[data-video-experience]");
const cinematicStage = cinematic?.querySelector("[data-video-stage]");
const siteHeader = document.querySelector(".site-header");
const experienceVideo = cinematic?.querySelector("[data-scroll-video]");
const experienceCanvas = cinematic?.querySelector("[data-scroll-canvas]");
const canvasContext = experienceCanvas?.getContext("2d", { alpha: false, desynchronized: true });
const videoEndcard = cinematic?.querySelector("[data-video-endcard]");
const videoInstruction = cinematic?.querySelector("[data-video-instruction]");
const videoPercent = cinematic?.querySelector("[data-video-percent]");
const editorialImage = document.querySelector("[data-editorial-image]");
const parallaxImages = [editorialImage].filter(Boolean);
const activeParallaxImages = new Set();
let cinematicTravel = 1;
let cinematicStartScroll = 0;
let scrollFrame = 0;
let stickyHeaderHeight = 88;
let videoStarted = !prefersReducedMotion;
let videoDuration = 13.208333;
let videoFinished = false;
let frameSequence = null;
let frameSequencePromise = null;
let targetFrameIndex = 0;
let targetFrameProgress = 0;
let lastDrawnFrameIndex = -1;
let frameDrawPending = false;
const frameSheets = new Map();
let frameSequenceErrorShown = false;

const clamp = (value, minimum = 0, maximum = 1) => Math.min(maximum, Math.max(minimum, value));
const smoothStep = (start, end, value) => {
  const progress = clamp((value - start) / (end - start));
  return progress * progress * (3 - 2 * progress);
};
const showFrameSequenceError = (error) => {
  console.error("Could not load the house animation frames.", error);
  if (frameSequenceErrorShown) return;
  frameSequenceErrorShown = true;
  if (videoInstruction) videoInstruction.textContent = "The house film could not be loaded. Please reload and try again.";
  videoInstruction?.classList.add("is-visible");
};
const loadFrameSequence = async () => {
  const response = await fetch(experienceCanvas.dataset.frameManifest);
  if (!response.ok) throw new Error(`Frame manifest returned HTTP ${response.status}.`);
  const manifest = await response.json();
  if (!manifest || !Number.isFinite(manifest.frameCount) || manifest.frameCount < 1
    || !Number.isFinite(manifest.fps) || manifest.fps < 1
    || !Number.isFinite(manifest.width) || manifest.width < 1
    || !Number.isFinite(manifest.height) || manifest.height < 1
    || !Number.isFinite(manifest.framesPerSheet) || manifest.framesPerSheet < 1
    || !Number.isFinite(manifest.columns) || manifest.columns < 1
    || !Number.isFinite(manifest.rows) || manifest.rows < 1
    || !Number.isFinite(manifest.duration) || manifest.duration <= 0) {
    throw new Error("The house animation frame manifest is invalid.");
  }
  return manifest;
};
const pruneFrameSheets = (keepIndex) => {
  const candidates = [...frameSheets.entries()]
    .sort((first, second) => Math.abs(second[0] - keepIndex) - Math.abs(first[0] - keepIndex));
  while (frameSheets.size > 2 && candidates.length) {
    const [index, resource] = candidates.shift();
    if (index === keepIndex) continue;
    frameSheets.delete(index);
    Promise.resolve(resource).then((bitmap) => bitmap.close()).catch((error) => {
      console.error("Could not release a house animation frame sheet.", error);
    });
  }
};
const loadFrameSheet = (index) => {
  const cachedSheet = frameSheets.get(index);
  if (cachedSheet) return Promise.resolve(cachedSheet);
  const sheetUrl = `${experienceCanvas.dataset.frameBase}${String(index + 1).padStart(3, "0")}.webp`;
  let pendingSheet;
  pendingSheet = fetch(sheetUrl)
    .then((response) => {
      if (!response.ok) throw new Error(`Frame sheet ${index + 1} returned HTTP ${response.status}.`);
      return response.blob();
    })
    .then((blob) => createImageBitmap(blob))
    .then((bitmap) => {
      if (frameSheets.get(index) === pendingSheet) frameSheets.set(index, bitmap);
      pruneFrameSheets(index);
      return bitmap;
    })
    .catch((error) => {
      if (frameSheets.get(index) === pendingSheet) frameSheets.delete(index);
      throw error;
    });
  frameSheets.set(index, pendingSheet);
  return pendingSheet;
};
const drawCurrentSequenceFrame = () => {
  if (!videoStarted || !frameSequence || !canvasContext || frameDrawPending
    || targetFrameIndex === lastDrawnFrameIndex) return;
  const sheetIndex = Math.floor(targetFrameIndex / frameSequence.framesPerSheet);
  frameDrawPending = true;
  loadFrameSheet(sheetIndex).then((bitmap) => {
    const frameIndex = targetFrameIndex;
    if (!videoStarted || Math.floor(frameIndex / frameSequence.framesPerSheet) !== sheetIndex
      || frameIndex === lastDrawnFrameIndex) return;
    const frameInSheet = frameIndex % frameSequence.framesPerSheet;
    const frameWidth = bitmap.width / frameSequence.columns;
    const frameHeight = bitmap.height / frameSequence.rows;
    if (experienceCanvas.width !== frameWidth || experienceCanvas.height !== frameHeight) {
      experienceCanvas.width = frameWidth;
      experienceCanvas.height = frameHeight;
    }
    canvasContext.drawImage(
      bitmap,
      (frameInSheet % frameSequence.columns) * frameWidth,
      Math.floor(frameInSheet / frameSequence.columns) * frameHeight,
      frameWidth,
      frameHeight,
      0,
      0,
      frameWidth,
      frameHeight,
    );
    lastDrawnFrameIndex = frameIndex;
    cinematicStage.classList.add("has-frame");
    const nextSheet = sheetIndex + 1;
    if (nextSheet < Math.ceil(frameSequence.frameCount / frameSequence.framesPerSheet) && !frameSheets.has(nextSheet)) {
      loadFrameSheet(nextSheet).catch((error) => {
        console.warn("Could not preload the next house animation frame sheet.", error);
      });
    }
    pruneFrameSheets(sheetIndex);
  }).catch(showFrameSequenceError).finally(() => {
    frameDrawPending = false;
    if (frameSequence && videoStarted
      && Math.floor(targetFrameIndex / frameSequence.framesPerSheet) !== sheetIndex) {
      drawCurrentSequenceFrame();
    }
  });
};
const drawSequenceFrame = (progress) => {
  if (!experienceCanvas || !canvasContext) return;
  targetFrameProgress = clamp(progress);
  if (!frameSequencePromise) {
    frameSequencePromise = loadFrameSequence().then((manifest) => {
      frameSequence = manifest;
      targetFrameIndex = Math.round(targetFrameProgress * (frameSequence.frameCount - 1));
      drawCurrentSequenceFrame();
    }).catch((error) => {
      showFrameSequenceError(error);
    });
  }
  if (frameSequence) {
    targetFrameIndex = Math.round(targetFrameProgress * (frameSequence.frameCount - 1));
    drawCurrentSequenceFrame();
  }
};

if (videoStarted) {
  cinematic?.classList.add("is-started");
  cinematicStage?.classList.add("is-started", "is-scrubbing");
} else if (experienceVideo) {
  experienceVideo.controls = true;
  if (videoInstruction) videoInstruction.textContent = "Use the video controls to watch the film.";
}

const measureCinematic = () => {
  stickyHeaderHeight = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-height")) || 88;
  if (cinematic) {
    const sectionTop = cinematic.getBoundingClientRect().top + window.scrollY;
    cinematicStartScroll = Math.max(0, sectionTop - stickyHeaderHeight);
    cinematicTravel = Math.max(1, cinematic.offsetHeight - window.innerHeight + sectionTop - cinematicStartScroll);
  }
};
measureCinematic();
window.addEventListener("resize", measureCinematic, { passive: true });

experienceVideo?.addEventListener("error", () => {
  if (videoInstruction) videoInstruction.textContent = "The house film could not be loaded. Please reload and try again.";
});

if (parallaxImages.length && !prefersReducedMotion) {
  const imageObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      const image = entry.target.querySelector("img");
      if (entry.isIntersecting) {
        activeParallaxImages.add(entry.target);
        if (image) image.style.willChange = "transform";
      } else {
        activeParallaxImages.delete(entry.target);
        if (image) image.style.willChange = "auto";
      }
    });
  }, { rootMargin: "120px 0px" });
  parallaxImages.forEach((target) => imageObserver.observe(target));
}

const updateScrollScene = () => {
  const imageUpdates = [];
  const viewportHeight = Math.max(window.innerHeight, 1);
  let cinematicUpdate = null;

  if (cinematic && cinematicStage && experienceVideo) {
    const bounds = cinematic.getBoundingClientRect();
    const isImmersive = videoStarted && !prefersReducedMotion
      && window.scrollY > 8
      && bounds.top < stickyHeaderHeight
      && bounds.bottom > viewportHeight;
    cinematic.classList.toggle("is-immersive", isImmersive);
    siteHeader?.classList.toggle("is-cinematic-hidden", isImmersive);
    const progress = videoStarted && !prefersReducedMotion
      ? clamp((window.scrollY - cinematicStartScroll) / cinematicTravel)
      : 0;
    if (videoStarted && !prefersReducedMotion) drawSequenceFrame(progress);
    cinematicUpdate = {
      progress,
      endcardOpacity: videoStarted && !prefersReducedMotion ? smoothStep(0.94, 1, progress) : 0,
    };
  }

  activeParallaxImages.forEach((element) => {
    const bounds = element.getBoundingClientRect();
    const distance = clamp((viewportHeight / 2 - (bounds.top + bounds.height / 2)) / viewportHeight, -1.2, 1.2);
    imageUpdates.push({
      image: element.querySelector("img"),
      x: `${Math.sin((distance + .5) * 1.7) * 10}px`,
      y: `${distance * -14}px`,
      zoom: String(Math.max(0, 1 - Math.abs(distance)) * .035),
    });
  });

  if (cinematicUpdate) {
    const { progress, endcardOpacity } = cinematicUpdate;
    const contentFade = smoothStep(0.015, 0.13, progress);
    if (videoPercent) videoPercent.textContent = `${String(Math.round(progress * 100)).padStart(2, "0")}%`;
    cinematicStage.style.setProperty("--endcard-opacity", String(endcardOpacity));
    cinematicStage.style.setProperty("--content-opacity", String(1 - contentFade));
    cinematicStage.style.setProperty("--content-shift", `${contentFade * 12}px`);
    videoEndcard?.classList.toggle("is-visible", endcardOpacity > 0);
    if (videoStarted && !prefersReducedMotion) {
      if (progress >= 0.999 && !videoFinished) {
        videoFinished = true;
        cinematicStage.classList.add("is-finished");
        videoEndcard?.classList.add("is-visible");
        videoEndcard?.classList.add("is-ready");
        videoEndcard?.setAttribute("aria-hidden", "false");
        if (videoInstruction) videoInstruction.textContent = "The film is complete. Scroll back up to rewind or continue exploring.";
      } else if (progress < 0.999 && videoFinished) {
        videoFinished = false;
        cinematicStage.classList.remove("is-finished");
        videoEndcard?.classList.remove("is-visible", "is-ready");
        videoEndcard?.setAttribute("aria-hidden", "true");
        if (videoInstruction) videoInstruction.textContent = "Scroll down to explore the home; scroll back up to rewind.";
      }
    }
  }

  imageUpdates.forEach(({ image, x, y, zoom }) => {
    if (!image) return;
    image.style.setProperty("--image-drift-x", x);
    image.style.setProperty("--image-drift", y);
    image.style.setProperty("--image-zoom", zoom);
  });
  scrollFrame = 0;
};

const requestScrollSceneUpdate = () => {
  if (!scrollFrame && !prefersReducedMotion) {
    scrollFrame = window.requestAnimationFrame(updateScrollScene);
  }
};
experienceVideo?.addEventListener("ended", () => {
  if (!prefersReducedMotion) return;
  videoFinished = true;
  cinematicStage?.classList.add("is-finished");
  cinematicStage?.style.setProperty("--endcard-opacity", "1");
  if (videoPercent) videoPercent.textContent = "100%";
  videoEndcard?.classList.add("is-visible");
  videoEndcard?.classList.add("is-ready");
  videoEndcard?.setAttribute("aria-hidden", "false");
  if (videoInstruction) videoInstruction.textContent = "The film is complete. Continue to explore the studio.";
});
experienceVideo?.addEventListener("timeupdate", () => {
  if (!prefersReducedMotion || !videoStarted || !Number.isFinite(videoDuration) || videoDuration <= 0) return;
  const progress = clamp(experienceVideo.currentTime / videoDuration);
  if (videoPercent) videoPercent.textContent = `${String(Math.round(progress * 100)).padStart(2, "0")}%`;
});
experienceVideo?.addEventListener("loadedmetadata", () => {
  if (prefersReducedMotion) videoDuration = experienceVideo.duration;
  requestScrollSceneUpdate();
});
window.addEventListener("scroll", requestScrollSceneUpdate, { passive: true });
window.addEventListener("resize", requestScrollSceneUpdate, { passive: true });
if (!prefersReducedMotion) updateScrollScene();

const projectCarousel = document.querySelector("[data-project-carousel]");
const projectCards = projectCarousel ? [...projectCarousel.querySelectorAll(".project-card")] : [];
const projectDots = document.querySelector("[data-project-dots]");
const previousProject = document.querySelector("[data-project-previous]");
const nextProject = document.querySelector("[data-project-next]");

if (projectCarousel && projectDots && projectCards.length) {
  const dots = projectCards.map((card, index) => {
    const dot = document.createElement("button");
    const projectName = card.querySelector("h3")?.textContent.replace(/^\s*\d+\s*/, "").trim() || `project ${index + 1}`;
    dot.type = "button";
    dot.className = "project-dot";
    dot.setAttribute("aria-label", `Show ${projectName}`);
    dot.setAttribute("aria-pressed", "false");
    dot.addEventListener("click", () => {
      projectCards[index].scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "nearest",
        inline: "start",
      });
    });
    projectDots.append(dot);
    return dot;
  });

  const setActiveProject = (activeIndex) => {
    dots.forEach((dot, index) => {
      const active = index === activeIndex;
      dot.classList.toggle("is-active", active);
      dot.setAttribute("aria-pressed", String(active));
    });
  };

  const projectObserver = new IntersectionObserver((entries) => {
    const mostVisible = entries
      .filter((entry) => entry.isIntersecting)
      .sort((first, second) => second.intersectionRatio - first.intersectionRatio)[0];
    if (mostVisible) setActiveProject(projectCards.indexOf(mostVisible.target));
  }, { root: projectCarousel, threshold: [0.55, 0.75] });
  projectCards.forEach((card) => projectObserver.observe(card));

  const syncProjectArrows = () => {
    const maxScroll = projectCarousel.scrollWidth - projectCarousel.clientWidth;
    if (previousProject) previousProject.disabled = projectCarousel.scrollLeft <= 2;
    if (nextProject) nextProject.disabled = projectCarousel.scrollLeft >= maxScroll - 2;
  };

  let dragState = null;
  let suppressDraggedClick = false;
  projectCarousel.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    dragState = { pointerId: event.pointerId, startX: event.clientX, startScroll: projectCarousel.scrollLeft, dragging: false };
  });
  projectCarousel.addEventListener("pointermove", (event) => {
    if (!dragState) return;
    const distance = event.clientX - dragState.startX;
    if (!dragState.dragging && Math.abs(distance) > 5) {
      dragState.dragging = true;
      projectCarousel.classList.add("is-dragging");
      projectCarousel.setPointerCapture(dragState.pointerId);
    }
    if (dragState.dragging) {
      projectCarousel.scrollLeft = dragState.startScroll - distance;
      event.preventDefault();
    }
  });
  const endProjectDrag = () => {
    if (!dragState) return;
    if (dragState.dragging) {
      suppressDraggedClick = true;
      projectCarousel.classList.remove("is-dragging");
      window.setTimeout(() => {
        suppressDraggedClick = false;
      }, 0);
    }
    dragState = null;
    syncProjectArrows();
  };
  projectCarousel.addEventListener("pointerup", endProjectDrag);
  projectCarousel.addEventListener("pointercancel", endProjectDrag);
  projectCarousel.addEventListener("click", (event) => {
    if (!suppressDraggedClick) return;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  projectCarousel.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    projectCarousel.scrollBy({
      left: (event.key === "ArrowRight" ? 1 : -1) * (projectCards[0].getBoundingClientRect().width + 22),
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  });

  previousProject?.addEventListener("click", () => {
    projectCarousel.scrollBy({
      left: -(projectCards[0].getBoundingClientRect().width + 22),
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  });
  nextProject?.addEventListener("click", () => {
    projectCarousel.scrollBy({
      left: projectCards[0].getBoundingClientRect().width + 22,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  });
  projectCarousel.addEventListener("scroll", syncProjectArrows, { passive: true });
  window.addEventListener("resize", syncProjectArrows);
  syncProjectArrows();
}

if (!prefersReducedMotion) {
  document.querySelectorAll("[data-count], [data-progress-total]").forEach((counter) => {
    const target = Number(counter.textContent);
    if (!Number.isFinite(target)) return;
    const counterObserver = new IntersectionObserver((entries, observer) => {
      if (!entries[0].isIntersecting) return;
      const start = performance.now();
      const duration = 850;
      const animate = (now) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - (1 - progress) ** 3;
        counter.textContent = String(Math.round(target * eased));
        if (progress < 1) window.requestAnimationFrame(animate);
      };
      window.requestAnimationFrame(animate);
      observer.disconnect();
    }, { threshold: 0.6 });
    counterObserver.observe(counter);
  });
}

const contactForm = document.querySelector("#contact-form");
const formStatus = document.querySelector("#form-status");

contactForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submitButton = contactForm.querySelector('button[type="submit"]');
  const formData = new FormData(contactForm);
  const payload = Object.fromEntries(formData.entries());

  submitButton.disabled = true;
  formStatus.textContent = "Sending your note...";
  formStatus.classList.remove("is-error");

  try {
    const response = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "We couldn't send your enquiry. Please try again.");
    }

    formStatus.textContent = result.message;
    contactForm.reset();
  } catch (error) {
    formStatus.textContent = error.message || "Something went wrong. Please try again.";
    formStatus.classList.add("is-error");
  } finally {
    submitButton.disabled = false;
  }
});

document.querySelector("#year").textContent = new Date().getFullYear();
