if (location.hash === '#menu') location.replace('/menu');

const gallery = document.querySelector('.kitchenGallery');
const slides = [...gallery.querySelectorAll('.slide')];
const controls = gallery.querySelector('.galleryControls');
const toggle = controls.querySelector('[data-action="play"]');
const preference = matchMedia('(prefers-reduced-motion: reduce)');
let paused = preference.matches;
let visible = false;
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

function updatePlayback() {
  clearInterval(timer);
  toggle.querySelector('img').src = paused ? '/icons/play.svg' : '/icons/pause.svg';
  toggle.setAttribute('aria-label', paused ? 'Play slideshow' : 'Pause slideshow');
  if (!paused && visible && !document.hidden && !gallery.matches(':hover')) {
    timer = setInterval(() => displaySlide(1), 6500);
  }
}

controls.hidden = false;
controls.addEventListener('click', event => {
  const action = event.target.closest('button')?.dataset.action;
  if (!action) return;
  if (action === 'play') paused = !paused;
  else {
    paused = true;
    displaySlide(action === 'next' ? 1 : -1);
  }
  updatePlayback();
});
gallery.addEventListener('focusin', event => {
  if (!gallery.contains(event.relatedTarget) && event.target.matches(':focus-visible')) {
    paused = true;
    updatePlayback();
  }
});
gallery.addEventListener('mouseenter', updatePlayback);
gallery.addEventListener('mouseleave', updatePlayback);
document.addEventListener('visibilitychange', updatePlayback);
preference.addEventListener('change', () => { paused = preference.matches; updatePlayback(); });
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
