'use strict';

export const LINKS = {
  live: 'https://virtual-reality-3d-game.onrender.com/',
  vercel: 'https://virtual-reality-3d-game.vercel.app/',
  github: 'https://github.com/BlackBossX/virtual-reality-3d-game',
  readme: 'https://github.com/BlackBossX/virtual-reality-3d-game#readme',
  architecture: 'https://github.com/BlackBossX/virtual-reality-3d-game/blob/main/docs/ARCHITECTURE.md',
  deployment: 'https://github.com/BlackBossX/virtual-reality-3d-game/blob/main/docs/DEPLOYMENT.md',
  campusIdentity: 'https://github.com/BlackBossX/virtual-reality-3d-game/blob/main/docs/CAMPUS_IDENTITY.md',
  mobileGeometry: 'https://github.com/BlackBossX/virtual-reality-3d-game/blob/main/docs/MOBILE_GEOMETRY.md',
  signsRecovery: 'https://github.com/BlackBossX/virtual-reality-3d-game/blob/main/docs/SIGNS_AND_RECOVERY.md',
  festival: 'https://github.com/BlackBossX/virtual-reality-3d-game/blob/main/docs/FESTIVAL.md',
  product: 'https://github.com/BlackBossX/virtual-reality-3d-game/blob/main/PRODUCT.md',
};

export const TEAM = [
  { name: 'T.M.D.P.M De Alwis', id: 'EC/2022/012' },
  { name: 'K R Randika', id: 'EC/2022/043' },
  { name: 'W M P Weerasekara', id: 'EC/2022/021' },
  { name: 'G S R P Fernando', id: 'EC/2022/064' },
  { name: 'T G R Sadeepa', id: 'EC/2022/067' },
  { name: 'K G H D Bandara', id: 'EC/2022/037' },
  { name: 'T B Bopage', id: 'EC/2022/016' },
];

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]),
  );

const headline = (title, sub = '') =>
  `<h2>${title}</h2>${sub ? `<p class="lead">${sub}</p>` : ''}`;

const metric = (v, label, note = '') =>
  `<div class="metric"><strong>${v}</strong><span>${label}</span>${
    note ? `<small>${note}</small>` : ''
  }</div>`;

const note = (s) => `<p class="note">${s}</p>`;

const media = (src, alt) =>
  `<div class="media-frame"><img src="${src}" alt="${esc(alt)}" loading="lazy"></div>`;

const img = (src, alt) => `<img src="${src}" alt="${esc(alt)}" loading="lazy">`;

export const slides = [
  {
    title: 'Campus Days',
    section: 'University of Kelaniya · Faculty of Science',
    theme: 'dark cover',
    render: () => `
      <div class="cover-layout">
        <div class="cover-main">
          <span class="cover-kicker">Group project · Faculty of Science</span>
          <h1>Campus Days</h1>
          <p class="lead">Walk the University of Kelaniya Science campus in the browser — alone or with friends, on desktop or phone, including Google Cardboard stereo.</p>
          <button class="primary" type="button" data-next>Begin presentation</button>
          <div class="caption-strip">
            <span class="chip teal">3D walkthrough</span>
            <span class="chip gold">4-player rooms</span>
            <span class="chip coral">Voice chat</span>
            <span class="chip leaf">Cardboard VR</span>
          </div>
        </div>
        <div class="cover-visual-stack">
          <img class="cover-visual" src="assets/character-selection.png" alt="Campus Days character selection screen">
          <div class="cover-thumbs">
            ${img('assets/preview_aerial.jpg', 'Campus aerial view')}
            ${img('assets/preview_palm_walk.jpg', 'Palm walk')}
          </div>
        </div>
      </div>
      <div class="cover-bottom">
        <span>Seven students · one shared world</span>
        <span>Play live · virtual-reality-3d-game.onrender.com</span>
      </div>`,
  },
  {
    title: 'The team',
    section: 'Seven contributors',
    render: () => `
      ${headline('Seven students. One campus world.', 'Built together for University of Kelaniya · Faculty of Science.')}
      <div class="mosaic-3">
        ${img('assets/preview_faculty_sign.jpg', 'Faculty of Science sign')}
        ${img('assets/preview_entrance_monument.jpg', 'Entrance monument')}
        ${img('assets/preview_aerial.jpg', 'Campus aerial')}
      </div>
      <ul class="team-grid team-grid-compact">
        ${TEAM.map(
          (m) =>
            `<li><span class="name">${esc(m.name)}</span><span class="id">${esc(m.id)}</span></li>`,
        ).join('')}
      </ul>`
  },
  {
    title: 'Why we built it',
    section: 'Motivation',
    theme: 'dark statement',
    render: () => `
      <h2>Make Kelaniya Science<br>walkable from a browser.</h2>
      <div class="statement-bottom">
        <p>Remote visitors and classmates should explore a recognisable Faculty of Science campus together — on desktop or phone, including Cardboard — without installing a native app.</p>
        <div class="stack">
          ${media('assets/preview_palm_walk.jpg', 'Palm-lined campus walk')}
          <div class="caption-strip">
            <span class="chip">Keyboard-first</span>
            <span class="chip">Phone + Cardboard</span>
            <span class="chip">No accounts needed</span>
          </div>
        </div>
      </div>`,
  },
  {
    title: 'What we shipped',
    section: 'Product overview',
    render: () => `
      ${headline('A full campus experience in one site')}
      <div class="metrics four">
        ${metric('10', 'Characters', 'Animated Quaternius GLBs')}
        ${metric('4', 'Players / room', 'Invite codes & links')}
        ${metric('SBS', 'Cardboard stereo', '64 mm eye separation')}
        ${metric('2', 'Minigames', 'Cricket & canteen carrom')}
      </div>
      <div class="mosaic-3">
        ${img('assets/character-selection.png', 'Character lobby')}
        ${img('assets/preview_field_terraces.jpg', 'Playing field terraces')}
        ${img('assets/preview_auditorium_tree.jpg', 'Auditorium and festive tree')}
      </div>
      <div class="caption-strip">
        <span class="chip teal">Solo walk</span>
        <span class="chip gold">Voice rooms</span>
        <span class="chip coral">Festival layer</span>
        <span class="chip leaf">Cricket &amp; carrom</span>
      </div>`
  },
  {
    title: 'How a session flows',
    section: 'User journey',
    render: () => `
      ${headline('From lobby to campus in four beats')}
      <div class="split">
        <ol class="step-list">
          <li><div><strong>Choose a character</strong><br>Drag to rotate the live preview. The choice is remembered.</div></li>
          <li><div><strong>Explore alone or with friends</strong><br>Create or join a six-character room code / invite link.</div></li>
          <li><div><strong>Ready &amp; load together</strong><br>Everyone readies; play starts only when the map has loaded for all.</div></li>
          <li><div><strong>Walk, talk, play</strong><br>Shared avatars, voice, festival actions, cricket and carrom.</div></li>
        </ol>
        <div class="stack">
          ${media('assets/character-selection.png', 'Character selection lobby')}
          <div class="mosaic-3" style="grid-template-columns:1fr 1fr">
            ${img('assets/preview_junction_island.jpg', 'Road junction island')}
            ${img('assets/preview_hall.jpg', 'Campus hall')}
          </div>
        </div>
      </div>`,
  },
  {
    title: 'VR on phones',
    section: 'Mobile & Cardboard',
    render: () => `
      ${headline('Cardboard without WebXR', 'Commodity phones stay first-class — look with the phone, move with a keyboard.')}
      <div class="split">
        <div>
          <ul class="feature-list">
            <li><strong>Look</strong> — phone orientation / head tracking after permission.</li>
            <li><strong>Move</strong> — USB or Bluetooth keyboard (mouse optional).</li>
            <li><strong>Stereo</strong> — side-by-side eyes at 64 mm IPD; toggle with <strong>C</strong>.</li>
            <li><strong>Recenter</strong> — <strong>R</strong> before placing the phone in a viewer.</li>
          </ul>
          <div class="takeaway">HTTPS is required for mic and motion outside localhost. Device pixel ratio is capped at 1.5 for frame stability.</div>
        </div>
        <div class="stack">
          ${media('assets/preview_new_building.jpg', 'New building facade')}
          <div class="panel gold">
            <p><strong>What we skipped on purpose</strong></p>
            <p>Lens distortion, QR calibration, positional tracking, and native Cardboard SDKs — so more phones can join.</p>
          </div>
        </div>
      </div>`,
  },
  {
    title: 'Multiplayer rooms',
    section: 'Four-player design',
    render: () => `
      ${headline('Rooms that stay coherent')}
      <div class="metrics three">
        ${metric('6', 'Character codes', 'Or share an invite link')}
        ${metric('15 Hz', 'Pose relay', 'Interpolated remote avatars')}
        ${metric('Slots', 'Distinct spawns', 'Safe starting areas')}
      </div>
      <div class="split">
        <div class="takeaway">Server-owned state: waiting → loading → playing. Ready votes clear on joins/leaves while waiting; late joins are blocked once loading starts.</div>
        <div class="photo-grid">
          ${img('assets/preview_aerial.jpg', 'Aerial campus')}
          ${img('assets/preview_pavilion.jpg', 'Pavilion')}
          ${img('assets/preview_a7.jpg', 'Building A7')}
        </div>
      </div>
      ${note('Rooms are process-local in memory — recovery does not survive a server restart without durable storage.')}`,
  },
  {
    title: 'Voice chat',
    section: 'WebRTC audio',
    render: () => `
      ${headline('Talk in the lobby and on campus')}
      <div class="split">
        <ul class="feature-list">
          <li><strong>Signaling</strong> on the room WebSocket; audio stays peer-to-peer.</li>
          <li><strong>Mute</strong> with <strong>M</strong>; enable mic before or after joining.</li>
          <li><strong>TURN</strong> keeps cross-network calls working when NAT blocks direct paths.</li>
          <li><strong>Cleanup</strong> — tracks stop on leave, including late permission grants.</li>
        </ul>
        <div class="stack">
          ${media('assets/preview_canteen_arrival.jpg', 'Approaching the base canteen')}
          <div class="panel coral">
            <p><strong>Room-scoped signaling</strong></p>
            <p>One room cannot signal or impersonate players in another. Voice continues across the map-loading barrier.</p>
          </div>
        </div>
      </div>`,
  },
  {
    title: 'Campus identity',
    section: 'Map & signs',
    render: () => `
      ${headline('A recognisable Science faculty', 'Photo-referenced buildings, roads, planting, plaques, and landmarks.')}
      <div class="photo-grid">
        ${img('assets/preview_aerial.jpg', 'Aerial view of campus')}
        ${img('assets/preview_faculty_sign.jpg', 'Faculty three-panel sign')}
        ${img('assets/preview_entrance_monument.jpg', 'Trilingual entrance monument')}
      </div>
      <div class="mosaic-6">
        ${img('assets/preview_plaque_dharmaloka.jpg', 'Dharmaloka plaque')}
        ${img('assets/preview_plaque_A7.jpg', 'A7 plaque')}
        ${img('assets/preview_palm_walk.jpg', 'Palm walk')}
        ${img('assets/preview_hall.jpg', 'Campus hall')}
        ${img('assets/preview_pavilion.jpg', 'Pavilion')}
        ${img('assets/preview_a7.jpg', 'Building A7')}
      </div>
      <div class="caption-strip">
        <span class="chip teal">Green wall plaques</span>
        <span class="chip gold">Faculty sign</span>
        <span class="chip coral">Trilingual monument</span>
        <span class="chip leaf">Sinhala &amp; Tamil shaping</span>
      </div>`
  },
  {
    title: 'Built for phones',
    section: 'Performance budget',
    render: () => `
      ${headline('Stay inside a mobile budget')}
      <div class="metrics four">
        ${metric('~120k', 'Triangles', 'Campus environment')}
        ${metric('~9.2', 'MiB GLB', 'Campus download')}
        ${metric('1.5', 'Max DPR', 'Stability over pixels')}
        ${metric('4', 'Avatars', 'Plus voice links')}
      </div>
      <div class="split">
        <div class="takeaway">Distance-culled foliage, batched static geometry, shared materials, and no heavy post-processing. Players are counted separately from the environment budget.</div>
        ${media('assets/preview_junction_island.jpg', 'Junction island with planting')}
      </div>
      ${note('A passing build or triangle count alone does not prove sustained phone FPS — especially in Cardboard stereo.')}`,
  },
  {
    title: 'Festival & places',
    section: 'Social layer',
    render: () => `
      ${headline('More than walking')}
      <div class="feature-cards">
        <article class="feature-card">
          ${img('assets/preview_auditorium.jpg', 'Faculty Auditorium')}
          <div class="body">
            <h3>Auditorium</h3>
            <p>Walk-in theatre with screen, seats, and proximity audio.</p>
          </div>
        </article>
        <article class="feature-card">
          ${img('assets/preview_auditorium_tree.jpg', 'Festive tree near auditorium')}
          <div class="body">
            <h3>Festival night</h3>
            <p>Madura Yamaya stage, string lights, Christmas tree &amp; snow.</p>
          </div>
        </article>
        <article class="feature-card">
          ${img('assets/preview_pavilion.jpg', 'Campus pavilion')}
          <div class="body">
            <h3>Emotes &amp; day/night</h3>
            <p>Groove, Wave, Clap, Cheer — shared with teammates.</p>
          </div>
        </article>
      </div>
      <div class="caption-strip">
        <span class="chip teal">DJ party at Dharmaloka</span>
        <span class="chip gold">Bench sit (V)</span>
        <span class="chip coral">Stage music</span>
        <span class="chip leaf">Local day / night</span>
      </div>`,
  },
  {
    title: 'Minigames',
    section: 'Cricket & carrom',
    render: () => `
      ${headline('Play together on campus')}
      <div class="duo-panels">
        <div class="panel leaf">
          <h3>Cricket</h3>
          <p>Bowl and bat at the pitch, run between deliveries, field the shared ball. Scorecard stays near the ground and hides on asphalt roads.</p>
          ${note('Match audio attenuates with distance and is silent beyond ~42 m.')}
        </div>
        <div class="panel coral">
          <h3>Carrom</h3>
          <p>Walk into the base canteen board for two- or four-player turns. Aim and power on screen or with keyboard; leave without leaving the room.</p>
          ${note('Server validates membership, turns, proximity and host snapshots.')}
        </div>
      </div>
      <div class="mosaic-3">
        ${img('assets/preview_field_terraces.jpg', 'Playing field terraces')}
        ${img('assets/preview_base_canteen.jpg', 'Base canteen')}
        ${img('assets/preview_canteen_arrival.jpg', 'Canteen arrival path')}
      </div>`,
  },
  {
    title: 'Architecture',
    section: 'How it is built',
    render: () => `
      ${headline('A thin, deliberate stack')}
      <div class="arch-grid">
        <article class="arch-card">
          <h3>Client</h3>
          <p>Three.js 0.187 · vanilla HTML/CSS/JS · self-contained production build.</p>
        </article>
        <article class="arch-card">
          <h3>Rooms</h3>
          <p>Node.js + ws · room state, pose relay, voice signaling.</p>
        </article>
        <article class="arch-card">
          <h3>Voice</h3>
          <p>WebRTC mesh · optional TURN · audio never through the room server.</p>
        </article>
      </div>
      <div class="split">
        <div class="takeaway">Five-minute disconnect reservation and private resume tokens recover same-tab refresh without putting secrets in public snapshots. Blender → GLB with Python generators and verification scripts.</div>
        ${media('assets/preview_new_building.jpg', 'Campus building detail')}
      </div>
      ${note('Preferred host: one Render Web Service. Vercel can serve static frontend only with a separate room server.')}`,
  },
  {
    title: 'Thank you',
    section: 'Demo & questions',
    theme: 'dark closing',
    render: () => `
      <h1>Thank you</h1>
      <p class="lead">Questions, walkthroughs, and live play welcome.</p>
      <div class="closing-mosaic">
        ${img('assets/preview_aerial.jpg', 'Aerial')}
        ${img('assets/preview_palm_walk.jpg', 'Palm walk')}
        ${img('assets/preview_faculty_sign.jpg', 'Faculty sign')}
        ${img('assets/character-selection.png', 'Lobby')}
      </div>
      <div class="closing-links">
        <a href="${LINKS.live}" target="_blank" rel="noopener">Open live demo</a>
        <a href="${LINKS.github}" target="_blank" rel="noopener">View GitHub repo</a>
        <button type="button" data-go="0">Back to the beginning</button>
      </div>
      <p class="note">Limits today: in-memory rooms, no accounts, no proximity voice attenuation, stereo without lens distortion.</p>`,
  },
];

export function sourceLinksHtml() {
  const items = [
    ['Live game (Render)', LINKS.live, 'Full multiplayer + voice host'],
    ['Static frontend (Vercel)', LINKS.vercel, 'Needs a separate room server for multiplayer'],
    ['GitHub repository', LINKS.github, 'Source, issues, and history'],
    ['README', LINKS.readme, 'Run locally and play controls'],
    ['PRODUCT.md', LINKS.product, 'Product behaviour and features'],
    ['Architecture', LINKS.architecture, 'Client, rooms, voice'],
    ['Deployment & TURN', LINKS.deployment, 'Hosting and cross-network voice'],
    ['Campus identity', LINKS.campusIdentity, 'Signs, plaques, landmarks'],
    ['Mobile geometry', LINKS.mobileGeometry, 'Budgets and culling'],
    ['Signs & recovery', LINKS.signsRecovery, 'Plaques and session resume'],
    ['Festival', LINKS.festival, 'Madura Yamaya and night mode'],
  ];

  return `
    <p class="lead" style="margin-bottom:8px">All project links for this presentation.</p>
    <div class="link-list">
      ${items
        .map(
          ([label, href, detail]) => `
        <a class="link-card" href="${href}" target="_blank" rel="noopener">
          <strong>${esc(label)}</strong>
          <span>${esc(detail)}</span>
          <span>${esc(href)}</span>
        </a>`,
        )
        .join('')}
    </div>`;
}
