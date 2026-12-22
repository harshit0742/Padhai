/* ---------- banner: the picture at the top of every page, and Change banner ----------
   Plain follows the theme; the four drawn scenes use the fixed scene colours in design/themes.css.
   A student's own photo stays on this device only (it's too big to sync). */
import { S, edit } from '../store.js';
import { dialog, esc, toast } from '../ui.js';

export const SCENES = [
  { id: 'plain', name: 'Plain, in your theme colours' },
  { id: 'desk', name: 'Morning desk' },
  { id: 'rain', name: 'Rainy window' },
  { id: 'night', name: 'Evening lamp' },
  { id: 'lib', name: 'Quiet library' },
];
export const PHOTO_KEY = 'padhai-v2-banner';
const PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;

const fill = name => `style="fill:var(--sc-${name})"`;

/** The same "random" books every time, so the picture doesn't change on each redraw. */
const seeded = () => {
  let seed = 7;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
};

const drawScene = id => {
  const random = seeded();
  const books = (x, y, end) => {
    let out = '';
    while (x < end) {
      const width = 11 + random() * 13;
      const height = 44 + random() * 30;
      if (x + width > end) break;
      const colour = `b${(random() * 5) | 0}`;
      out += `<rect x="${x}" y="${y - height}" width="${width}" height="${height}" rx="2" ${fill(colour)}/><rect x="${x}" y="${y - height + 9}" width="${width}" height="3" ${fill('hi')} opacity=".3"/>`;
      x += width + 1.5;
    }
    return out;
  };
  const plant = (x, y, scale) =>
    `<g transform="translate(${x} ${y}) scale(${scale})">${[-62, -38, -14, 12, 36, 60]
      .map((angle, i) => `<path transform="rotate(${angle})" d="M0 -34C-15 -60 -10 -96 0 -${112 - (i % 2) * 18}C12 -92 15 -60 0 -34" ${fill(i % 2 ? 'leaf2' : 'leaf')}/>`)
      .join('')}<path d="M-26 -40H26L19 0H-19z" ${fill('pot')}/><path d="M6 -40H26L19 0H8z" ${fill('shade')} opacity=".1"/></g>`;
  const night = id === 'night';
  const rain = id === 'rain'
    ? Array.from({ length: 34 }, () => {
        const x = 655 + random() * 240;
        const y = 36 + random() * 160;
        return `<path d="M${x.toFixed(1)} ${y.toFixed(1)}l-4 16" style="stroke:var(--sc-hi)" opacity=".6" stroke-width="1.6"/>`;
      }).join('')
    : '';
  const sky = night ? `<circle cx="845" cy="75" r="19" ${fill('moon')}/>` : id === 'rain' ? '' : `<circle cx="840" cy="90" r="27" ${fill('sun')}/>`;
  const pane = `<rect x="640" y="22" width="270" height="206" rx="6" ${fill('frame')} opacity="${night ? 0.35 : 1}"/><rect x="650" y="32" width="250" height="186" ${fill('sky')}/>${sky}<path d="M650 180Q715 130 780 168T900 150V218H650z" ${fill('hill')}/><path d="M650 202Q740 172 900 196V218H650z" ${fill('hill')} opacity=".7"/>${rain}<path d="M775 32V218M650 120H900" style="stroke:var(--sc-frame)" stroke-width="7" opacity="${night ? 0.4 : 1}"/>`;
  const shelves = id === 'lib'
    ? [92, 178, 262].map(y => `${books(30, y, 610)}<rect x="20" y="${y}" width="600" height="9" ${fill('shelf')}/>`).join('') +
      [92, 178, 262].map(y => `${books(940, y, 1190)}<rect x="930" y="${y}" width="270" height="9" ${fill('shelf')}/>`).join('')
    : `${books(300, 120, 500)}<rect x="280" y="120" width="250" height="8" rx="2" ${fill('desk')}/>${plant(508, 120, 0.45)}${books(960, 110, 1120)}<rect x="945" y="110" width="200" height="8" rx="2" ${fill('desk')}/>`;
  const beam = id === 'desk' || id === 'lib' ? `<path d="M650 218L900 218L760 320H420z" ${fill('beam')} opacity=".35"/>` : '';
  const glow = night ? `<circle cx="452" cy="205" r="130" ${fill('glow')} opacity=".13"/><circle cx="452" cy="205" r="75" ${fill('glow')} opacity=".2"/>` : '';
  return `<svg class="scene scene-${id}" viewBox="0 0 1200 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
    <rect width="1200" height="320" ${fill('wall')}/>${pane}${beam}${shelves}${glow}
    <rect y="268" width="1200" height="52" ${fill('desk')}/><rect y="268" width="1200" height="5" ${fill('hi')} opacity=".2"/>
    ${plant(985, 270, 1.15)}${plant(90, 270, 0.95)}
    <rect x="560" y="254" width="130" height="15" rx="3" ${fill('s1')}/><rect x="570" y="240" width="112" height="14" rx="3" ${fill('s2')}/><rect x="563" y="227" width="120" height="13" rx="3" ${fill('s3')}/>
    <path d="M420 268h64M452 268V190" style="stroke:var(--sc-pole)" stroke-width="7" stroke-linecap="round"/><path d="M415 195L434 148H470L489 195z" ${fill('lamp')}/>
    <path d="M745 236h42v26q0 8-8 8h-26q-8 0-8-8z" ${fill('cup')}/><path d="M787 243q16 2 13 13-3 7-14 6" style="stroke:var(--sc-cup)" stroke-width="5" fill="none"/>
    <path d="M758 227q-6-9 0-17M772 227q-6-9 0-17" style="stroke:var(--sc-hi)" stroke-width="3" fill="none" opacity=".55"/>
  </svg>`;
};

const plain = () => `<svg class="scene scene-plain" viewBox="0 0 1200 320" preserveAspectRatio="none" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="plain-fade" x2="0" y2="1"><stop offset="0" style="stop-color:var(--side)"/><stop offset="1" style="stop-color:var(--bg)"/></linearGradient>
    <radialGradient id="plain-glow" cx=".82" cy=".1" r=".7"><stop offset="0" style="stop-color:var(--acc);stop-opacity:.32"/><stop offset="1" style="stop-color:var(--acc);stop-opacity:0"/></radialGradient>
  </defs>
  <rect width="1200" height="320" fill="url(#plain-fade)"/><rect width="1200" height="320" fill="url(#plain-glow)"/>
</svg>`;

/** The picture for a scene id: Plain, or one of the drawn scenes. */
export const sceneSvg = id => (SCENES.some(scene => scene.id === id) && id !== 'plain' ? drawScene(id) : plain());

const readPhoto = () => {
  try {
    const photo = localStorage.getItem(PHOTO_KEY);
    return photo && PHOTO.test(photo) ? photo : '';
  } catch {
    return '';
  }
};

/** What goes inside .banner: the picture and the Change banner button. */
export const bannerHtml = state => {
  const choice = state.prefs?.banner ?? 'plain';
  const photo = choice === 'own' ? readPhoto() : '';
  const picture = photo ? `<img class="banner-photo" src="${esc(photo)}" alt="">` : sceneSvg(choice === 'own' ? 'plain' : choice);
  return `${picture}<button type="button" class="banner-btn" id="change-banner">Change banner</button>`;
};

const choose = id => {
  edit(state => {
    state.prefs.banner = id;
  });
  toast('Banner changed');
};

/** Shrink a photo to at most 1400 px wide and keep it as a JPEG on this device. */
const keepPhoto = file =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('That picture couldn’t be opened. Try a JPEG or PNG photo.'));
    };
    image.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 1400 / image.width);
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      try {
        localStorage.setItem(PHOTO_KEY, canvas.toDataURL('image/jpeg', 0.75));
        resolve();
      } catch {
        reject(new Error('That photo is too big to keep on this device. Try a smaller one.'));
      }
    };
    image.src = url;
  });

export const openBannerDialog = () => {
  const current = S.prefs.banner ?? 'plain';
  dialog({
    title: 'Choose a banner',
    submitLabel: 'Done',
    body: `
      <div class="scene-picker">
        ${SCENES.map(scene => `<button type="button" class="scene-option" id="banner-${scene.id}" data-scene="${scene.id}" aria-pressed="${scene.id === current}">${sceneSvg(scene.id)}<span>${esc(scene.name)}</span></button>`).join('')}
      </div>
      <div class="field">
        <label for="banner-photo">Or use your own photo, kept on this device</label>
        <input id="banner-photo" name="photo" type="file" accept="image/*">
      </div>`,
    onSubmit: () => true,
    mount: (form, api) => {
      form.addEventListener('click', event => {
        const option = event.target.closest('[data-scene]');
        if (!option) return;
        api.close();
        choose(option.dataset.scene);
      });
      form.elements.photo.addEventListener('change', async event => {
        const file = event.target.files[0];
        if (!file) return;
        try {
          await keepPhoto(file);
          api.close();
          choose('own');
        } catch (error) {
          api.showError(error.message);
        }
      });
    },
  });
};

/** Fill the banner on a freshly drawn page. */
export const bindBanner = (view, state) => {
  const banner = view.querySelector('.banner');
  if (!banner) return;
  banner.innerHTML = bannerHtml(state);
  banner.querySelector('#change-banner').addEventListener('click', openBannerDialog);
};
