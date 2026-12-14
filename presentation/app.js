'use strict';

import { slides, sourceLinksHtml } from './slides.js';

const $ = (s) => document.querySelector(s);

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]),
  );

let index = 0;
let touch = null;

function render(direction = 1) {
  const s = slides[index];
  $('#stage').innerHTML = `<section class="slide slide-${index + 1} ${s.theme || ''} ${
    direction < 0 ? 'back' : ''
  }" aria-label="Slide ${index + 1}: ${esc(s.title)}">${s.render()}</section>`;
  $('#stage').scrollTop = 0;
  document.documentElement.classList.toggle('on-dark', (s.theme || '').includes('dark'));
  $('#section-name').textContent = s.section;
  $('#header-caption').textContent = s.title;
  $('#counter').textContent = `${String(index + 1).padStart(2, '0')} / ${slides.length}`;
  $('#fs-counter').textContent = String(index + 1).padStart(2, '0');
  $('#progress-fill').style.width = `${((index + 1) / slides.length) * 100}%`;
  $('#previous').disabled = index === 0;
  $('#next').disabled = index === slides.length - 1;
  $('#announce').textContent = `Slide ${index + 1} of ${slides.length}: ${s.title}`;
  document.title = `${s.title} · Campus Days`;
  bindSlideActions();
}

function bindSlideActions() {
  document.querySelectorAll('[data-next]').forEach((b) => {
    b.onclick = () => navigate(index + 1);
  });
  document.querySelectorAll('[data-go]').forEach((b) => {
    b.onclick = () => navigate(Number(b.dataset.go));
  });
}

function navigate(n) {
  const next = Math.max(0, Math.min(slides.length - 1, n));
  if (next === index) return;
  const direction = next > index ? 1 : -1;
  index = next;
  history.replaceState(null, '', `#${index + 1}`);
  render(direction);
}

async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    $('#announce').textContent =
      'Fullscreen is unavailable. Use the browser fullscreen command or continue with arrow keys.';
  }
}

$('#previous').onclick = () => navigate(index - 1);
$('#next').onclick = () => navigate(index + 1);

$('.brand').onclick = (e) => {
  e.preventDefault();
  navigate(0);
};

$('#overview').onclick = () => {
  $('#slide-list').innerHTML = slides
    .map(
      (s, i) =>
        `<button type="button" data-jump="${i}" class="${i === index ? 'current' : ''}">
          <span>${i + 1} / ${slides.length} · ${esc(s.section)}</span>
          <strong>${esc(s.title)}</strong>
        </button>`,
    )
    .join('');
  document.querySelectorAll('[data-jump]').forEach((b) => {
    b.onclick = () => {
      $('#contents').close();
      navigate(Number(b.dataset.jump));
    };
  });
  $('#contents').showModal();
  $('#overview').setAttribute('aria-expanded', 'true');
};

$('#contents').addEventListener('close', () => {
  $('#overview').setAttribute('aria-expanded', 'false');
});

$('#source').onclick = () => {
  $('#source-title').textContent = 'Project links';
  $('#source-content').innerHTML = sourceLinksHtml();
  $('#source-dialog').showModal();
};

document.querySelectorAll('[data-close]').forEach((b) => {
  b.onclick = () => $(`#${b.dataset.close}`).close();
});

$('#fullscreen').onclick = fullscreen;

document.addEventListener('fullscreenchange', () => {
  $('#fullscreen').textContent = document.fullscreenElement
    ? 'Exit full screen'
    : 'Full screen';
});

document.addEventListener('keydown', (e) => {
  if (
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    document.querySelector('dialog[open]') ||
    e.target.closest('input, select, textarea')
  ) {
    return;
  }

  const interactive = e.target.closest('button, a');

  if (['ArrowRight', 'PageDown'].includes(e.key) || (e.key === ' ' && !interactive)) {
    e.preventDefault();
    navigate(index + 1);
  } else if (['ArrowLeft', 'PageUp'].includes(e.key)) {
    e.preventDefault();
    navigate(index - 1);
  } else if (e.key === 'Home') {
    e.preventDefault();
    navigate(0);
  } else if (e.key === 'End') {
    e.preventDefault();
    navigate(slides.length - 1);
  } else if (e.key.toLowerCase() === 'f' && !interactive) {
    fullscreen();
  }
});

$('#stage').addEventListener(
  'touchstart',
  (e) => {
    touch = e.target.closest('input, button, a, table')
      ? null
      : { x: e.touches[0].clientX, y: e.touches[0].clientY };
  },
  { passive: true },
);

$('#stage').addEventListener(
  'touchend',
  (e) => {
    if (!touch) return;
    const dx = e.changedTouches[0].clientX - touch.x;
    const dy = e.changedTouches[0].clientY - touch.y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      navigate(index + (dx < 0 ? 1 : -1));
    }
    touch = null;
  },
  { passive: true },
);

function fromHash() {
  const n = Number(location.hash.slice(1)) - 1;
  index = Number.isInteger(n) && n >= 0 && n < slides.length ? n : 0;
  render();
}

window.addEventListener('hashchange', fromHash);
fromHash();
