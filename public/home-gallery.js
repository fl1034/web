if (location.hash === '#menu') location.replace('/menu');

const gallery = document.querySelector('.kitchenGallery');
const frames = gallery.querySelector('.frames');
const slides = [...gallery.querySelectorAll('.slide')];
const controls = gallery.querySelector('.galleryControls');
const toggle = controls.querySelector('[data-action="play"]');
const preference = matchMedia('(prefers-reduced-motion: reduce)');
const hover = matchMedia('(hover: hover)');
let playback = 'auto';
let visible = !('IntersectionObserver' in window);
let index = 0;
let timer;

function loadSlide(position) {
  const slide = slides[(position + slides.length) % slides.length];
  const image = slide.querySelector('img[data-src]');
  if (image) {
    image.src = image.dataset.src;
    image.removeAttribute('data-src');
  }
}

function displaySlide(step) {
  slides[index].setAttribute('aria-hidden', 'true');
  index = (index + step + slides.length) % slides.length;
  loadSlide(index);
  loadSlide(index + step);
  slides[index].setAttribute('aria-hidden', 'false');
  gallery.querySelector('.dishCaption').textContent = slides[index].dataset.name;
  gallery.querySelector('.counter').textContent = (index + 1) + ' / ' + slides.length;
}

function isPaused() {
  return playback === 'paused' || (playback === 'auto' && preference.matches);
}

function updatePlayback() {
  const paused = isPaused();
  toggle.querySelector('img').src = paused ? '/icons/play.svg' : '/icons/pause.svg';
  toggle.setAttribute('aria-label', paused ? 'Play slideshow' : 'Pause slideshow');
  const hoveringPhoto = playback === 'auto' && hover.matches && frames.matches(':hover');
  if (paused || !visible || document.hidden || hoveringPhoto) {
    clearInterval(timer);
    timer = undefined;
  } else if (timer === undefined) {
    timer = setInterval(() => displaySlide(1), 6500);
  }
}

controls.hidden = false;
controls.addEventListener('click', event => {
  const action = event.target.closest('button')?.dataset.action;
  if (!action) return;
  if (action === 'play') {
    playback = isPaused() ? 'playing' : 'paused';
    if (playback === 'playing') displaySlide(1);
  } else {
    playback = 'paused';
    displaySlide(action === 'next' ? 1 : -1);
  }
  updatePlayback();
});
gallery.addEventListener('focusin', event => {
  if (!gallery.contains(event.relatedTarget) && event.target.matches(':focus-visible')) {
    playback = 'paused';
    updatePlayback();
  }
});
frames.addEventListener('mouseenter', updatePlayback);
frames.addEventListener('mouseleave', updatePlayback);
document.addEventListener('visibilitychange', updatePlayback);
preference.addEventListener('change', () => {
  if (preference.matches && playback === 'playing') playback = 'auto';
  updatePlayback();
});
updatePlayback();

if ('IntersectionObserver' in window) {
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) {
      loadSlide(index - 1);
      loadSlide(index + 1);
    }
    updatePlayback();
  }, {threshold:0.3}).observe(gallery);
}
