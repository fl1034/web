if ('IntersectionObserver' in window) {
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('entering');
      reveal.unobserve(entry.target);
    }
  }, {threshold:0.18});
  function observePhotos() {
    reveal.disconnect();
    document.querySelectorAll('.cardphoto, .kitchenGallery, .visit').forEach(photo => {
      if (photo.getBoundingClientRect().top >= innerHeight) reveal.observe(photo);
    });
  }
  observePhotos();
  document.addEventListener('oliva:updated', observePhotos);
}
