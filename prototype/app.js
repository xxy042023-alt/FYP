/* Presentation routes and interactions for the Gatehouse demonstration. */
const { seed, apply, slots, policyLimits } = DemoModel;
const main = document.querySelector('#main');
const topbar = document.querySelector('#topbar');
const dialog = document.querySelector('#dialog');
const toast = document.querySelector('#toast');
const stateKey = 'gatehouse-demo-v1';
let state = loadState();
let shared = false;
let userId = sessionStorage.getItem('gatehouse-user') ?? 'student';
let applicationId = sessionStorage.getItem('gatehouse-application');
let adminActive = sessionStorage.getItem('gatehouse-admin') === 'active';
let mobileSection = 'home';
let adminSection = 'overview';
let roomId = 'atlas';
let doorId = 'atlas';
let tokenId = null;
let filter = 'All';
let scannerBusy = false;
let camera = null;
let toastTimer;
let renderedDoorId = null;

const icons = {
  mark: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM18 18h3v3h-3z"/>',
  home: '<path d="m3 10 9-7 9 7v10H3zM9 20v-6h6v6"/>',
  book: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4m-7 8h6"/>',
  history: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
  user: '<circle cx="12" cy="8" r="3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M16 5a3 3 0 1 1 0 6m2 3a5 5 0 0 1 4 5v2"/>',
  shield: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z"/><path d="m8 12 3 3 5-6"/>',
  door: '<path d="M4 21h16M6 21V3h12v18m-4-8h1"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4h.01"/>',
  scan: '<path d="M4 8V4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4m0-4h16"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  open: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0"/>',
  phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="m10 2-1 3-3 1-3-1-2 4 3 2v3l-2 2 2 4 3-1 3 1 1 2h4l1-3 3-1 3 1 2-4-3-2v-3l2-2-2-4-3 1-3-1-1-2z" transform="translate(1 1) scale(.9)"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>'
};
const icon = (name) => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' + icons[name] + '</svg>';
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const btn = (label, action, style = '', data = '', sign = '') => '<button type="button" class="button ' + style + '" data-action="' + action + '" ' + data + '>' + (sign ? icon(sign) : '') + label + '</button>';
const badge = (label) => '<span class="badge ' + esc(label.toLowerCase().replaceAll(' ', '-')) + '">' + esc(label) + '</span>';
const room = (id) => state.rooms.find((item) => item.id === id);
const person = (id) => state.users.find((item) => item.id === id);
const facility = (id) => id === 'lab' ? 'Innovation Centre' : 'Campus Library';
const timestamp = (ms) => new Date(ms).toLocaleString('en-SG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const itemId = (id) => 'data-id="' + esc(id) + '"';
const user = () => person(userId);
const activeUser = () => user()?.status === 'Active';
const latestToken = () => state.tokens.find((item) => item.id === tokenId);
const codeFor = (token) => token ? 'GATEHOUSE-DEMO:' + token.id : '';
const route = () => ['admin', 'mobile', 'door'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'project';
const safeSeconds = (deadline) => Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
const header = (title, subtitle) => '<div class="section-head"><h1>' + title + '</h1><p>' + subtitle + '</p></div>';
const empty = (message) => '<p class="empty">' + message + '</p>';
const statusLine = (event) => '<div class="result-line">' + badge(event.status) + '<strong>' + esc(room(event.roomId)?.entry) + '</strong><p>' + esc(event.reason) + '</p><small>' + timestamp(event.time) + '</small></div>';

function loadState() {
  try { return JSON.parse(localStorage.getItem(stateKey)) || seed(); }
  catch { return seed(); }
}

async function sync() {
  try {
    if (!shared) return;
    const response = await fetch('api/state', { cache: 'no-store' });
    const next = (await response.json()).state;
    if (!next || next.revision <= state.revision) return;
    if (scannerBusy || camera || dialog.open || main.contains(document.activeElement) && document.activeElement.matches('input, select, textarea')) return;
    state = next;
    render();
  } catch { /* Keep rendering the most recent sample state. */ }
}

async function mutate(action, input = {}) {
  if (shared) {
    const response = await fetch('api/action', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, input })
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'The demo server could not complete the action.');
    state = payload.state;
    return payload.result;
  }
  state = loadState();
  if (action === 'scan' && input.scenario === 'timeout') {
    await new Promise((resolve) => setTimeout(resolve, state.policy.timeout * 1000));
    state = loadState();
  }
  const result = apply(state, action, input);
  localStorage.setItem(stateKey, JSON.stringify(state));
  return result;
}

function notify(message) {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3500);
}

function clearNotice() {
  clearTimeout(toastTimer);
  toast.hidden = true;
}

function openDialog(title, markup) {
  dialog.innerHTML = '<div class="dialog-head"><h2 id="dialog-title">' + title + '</h2>' + btn('<span class="sr-only">Close dialog</span>', 'close', 'icon', '', 'close') + '</div>' + markup;
  if (!dialog.open) dialog.showModal();
}

function tabs(items, key, action, style) {
  return '<nav class="' + style + '" aria-label="' + (style === 'rail-nav' ? 'Administration' : 'Mobile app') + '">' + items.map(([id, label, symbol]) =>
    '<button type="button" data-action="' + action + '" ' + itemId(id) + ' ' + (key === id ? 'aria-current="page"' : '') + '>' + icon(symbol) + '<span>' + label + '</span></button>'
  ).join('') + '</nav>';
}

function landing() {
  return '<div class="landing"><section class="hero"><div class="hero-copy"><p class="eyebrow">FINAL YEAR PROJECT <span></span> MIDPOINT PROTOTYPE</p>' +
    '<h1>Campus access,<br> <em>in your hands.</em></h1><p class="lede">Book a room, verify on your phone, and present a one-time QR at the door. One connected workflow for campus users and facility teams.</p>' +
    '<div class="actions"><a class="button primary" href="#mobile">' + icon('phone') + ' Try mobile demo</a><a class="button secondary" href="#admin">Open admin console</a></div>' +
    '<div class="hero-caption"><span>Secure QR-based Access and Verification System</span><span>FYP-26-S4-07</span></div></div>' +
    '<figure class="hero-image"><img src="assets/campus-entry.webp" alt="Concept image of a campus library entrance with a QR reader"><figcaption>' + icon('scan') + ' Campus entry concept</figcaption></figure></section>' +
    '<section class="journey" id="workflow"><div class="journey-head"><p class="eyebrow">THE DEMO</p><h2>From booking to entry</h2></div><div class="feature-grid">' +
    '<article><span class="mini-icon">' + icon('book') + '</span><h3>Reserve a space</h3><p>Find a room you can access, select a slot, and manage your bookings on mobile.</p><a href="#mobile">Open mobile</a></article>' +
    '<article><span class="mini-icon">' + icon('scan') + '</span><h3>Verify at the entrance</h3><p>Generate a short-lived QR after a simulated biometric check. Watch the door unlock and relock.</p><a href="#door">Open door simulator</a></article>' +
    '<article><span class="mini-icon">' + icon('shield') + '</span><h3>Manage access</h3><p>Review sample registrations, grant facility permissions, and inspect access decisions.</p><a href="#admin">Open admin console</a></article></div></section>' +
    '<section class="landing-note"><h2>Built for the midpoint review</h2><p>This prototype demonstrates how reservations, entitlement checks and access logs fit together. All accounts and records are sample data.</p></section></div>';
}

function eventTable(events) {
  if (!events.length) return empty('No access events match this view.');
  return '<div class="table-wrap"><table><thead><tr><th>Time</th><th>Account</th><th>Entrance</th><th>Outcome</th><th>Reason</th></tr></thead><tbody>' +
    events.map((event) => '<tr><td>' + timestamp(event.time) + '</td><td>' + esc(person(event.userId)?.name || 'Unknown') + '</td><td>' +
      esc(room(event.roomId)?.entry) + '</td><td>' + badge(event.status) + '</td><td>' + esc(event.reason) + '</td></tr>').join('') + '</tbody></table></div>';
}

function adminPanel() {
  const pending = state.users.filter((item) => item.status === 'Pending');
  const approved = state.events.filter((item) => item.status === 'Approved').length;
  const blockers = state.events.length - approved;
  if (adminSection === 'registrations') return header('Registrations', 'Review sample applications and record a decision.') + '<section class="panel"><h2>Application queue</h2>' +
    (state.users.some((item) => item.application) ? state.users.filter((item) => item.application).map((item) =>
      '<div class="list-row"><div><strong>' + esc(item.name) + '</strong><small>' + esc(item.email) + '</small></div>' + badge(item.status) +
      btn('Review', 'review', 'secondary compact', itemId(item.id)) + '</div>').join('') : empty('No applications.')) + '</section>';
  if (adminSection === 'permissions') return header('Accounts & access', 'Grant or revoke facility permissions and manage account status.') + '<section class="panel"><h2>Registered accounts</h2>' +
    state.users.filter((item) => ['Active', 'Suspended'].includes(item.status)).map((item) => '<div class="account-block"><div class="list-row"><div><strong>' + esc(item.name) +
      '</strong><small>' + esc(item.email) + '</small></div>' + badge(item.status) +
      btn(item.status === 'Active' ? 'Suspend' : 'Reactivate', 'account', 'secondary compact', itemId(item.id)) + '</div><div class="actions">' +
      [...new Set(state.rooms.map((it) => it.facility))].map((id) =>
        btn((item.permissions.includes(id) ? 'Revoke ' : 'Grant ') + facility(id), 'permission', 'secondary compact', itemId(item.id) + ' data-facility="' + esc(id) + '"')).join('') +
      '</div></div>').join('') + '</section>';
  if (adminSection === 'facilities') return header('Facilities & bookings', 'Review reservations and open or close sample entrances.') + '<section class="panel"><h2>Entrances</h2>' +
    state.rooms.map((item) => '<div class="list-row"><div><strong>' + esc(item.entry) + '</strong><small>' + esc(item.name) + '</small></div>' + badge(item.open ? 'Open' : 'Closed') +
      btn(item.open ? 'Close entrance' : 'Open entrance', 'room', 'secondary compact', itemId(item.id)) + '</div>').join('') +
    '</section><section class="panel"><h2>Reservations</h2>' + (state.bookings.length ? state.bookings.map((item) => '<div class="list-row"><div><strong>' +
      esc(room(item.roomId).name) + '</strong><small>' + esc(person(item.userId).name) + ' · ' + esc(slots.find((slot) => slot.id === item.slot).label) + '</small></div>' +
      badge(item.cancelled ? 'Cancelled' : 'Confirmed') + '</div>').join('') : empty('Confirmed and cancelled room reservations will appear here.')) + '</section>';
  if (adminSection === 'policies') return header('Demo policies', 'Changes apply to the next relevant scan or credential.') + '<section class="panel"><h2>Timing rules</h2><form data-form="policy" class="stack">' +
    Object.entries({ ttl: 'QR lifetime', timeout: 'Verification timeout', unlock: 'Unlock period' }).map(([key, label]) =>
      '<label>' + label + ' (seconds)<input type="number" required name="' + key + '" value="' + state.policy[key] + '" min="' + policyLimits[key][0] + '" max="' + policyLimits[key][1] + '"></label>').join('') +
    '<button class="button primary" type="submit">Save policies</button></form></section>';
  if (adminSection === 'activity') return header('Access activity', 'Inspect decisions from the door simulator and filter replay attempts.') +
    '<div class="filters" aria-label="Filter decisions">' + ['All', 'Approved', 'Denied', 'Replay'].map((label) => btn(label, 'filter', filter === label ? 'primary compact' : 'secondary compact', itemId(label))).join('') +
    '</div><section class="panel table-panel">' + eventTable(state.events.filter((event) => filter === 'All' || event.status === filter || event.type === filter)) + '</section>';
  return header('Access overview', 'Monitor registrations and entrance activity from one workspace.') +
    '<div class="metrics">' + [[pending.length, 'Pending applications', 'users'], [approved, 'Approved scans', 'check'], [blockers, 'Denied scans', 'alert']].map(([count, label, symbol]) =>
      '<article class="metric"><span class="mini-icon">' + icon(symbol) + '</span><div><p>' + label + '</p><strong>' + count + '</strong></div></article>').join('') +
    '</div><section class="panel table-panel"><div class="panel-title"><h2>Recent access activity</h2>' + btn('View all', 'admin-tab', 'secondary compact', itemId('activity')) + '</div>' +
    eventTable(state.events.slice(0, 6)) + '</section><section class="panel"><div class="panel-title"><div><h2>Review applications</h2><p>' + pending.length + ' awaiting a decision</p></div>' +
    btn('Open queue', 'admin-tab', 'secondary compact', itemId('registrations')) + '</div></section>';
}

function adminPage() {
  if (!adminActive) return '<section class="admin-entry panel"><span class="mini-icon">' + icon('shield') + '</span>' + header('Administration console', 'Use the sample administrator session to review registrations and campus access.') + btn('Enter admin demo', 'admin-login', 'primary') + '</section>';
  const nav = [
    ['overview', 'Overview', 'home'], ['registrations', 'Registrations', 'users'], ['permissions', 'Accounts & access', 'shield'],
    ['facilities', 'Facilities & bookings', 'book'], ['activity', 'Access activity', 'history'], ['policies', 'Demo policies', 'settings']
  ];
  return '<div class="admin-layout"><aside class="rail"><p class="eyebrow">ADMIN CONSOLE</p>' + tabs(nav, adminSection, 'admin-tab', 'rail-nav') +
    '<div class="rail-bottom">' + btn('Reset sample data', 'reset-prompt', 'secondary compact') + btn('Sign out', 'admin-logout', 'quiet compact') +
    '</div></aside><div class="admin-content">' + adminPanel() + '</div></div>';
}

function mobileHome() {
  const currentUser = user();
  const events = state.events.filter((event) => event.userId === currentUser.id);
  return '<div class="phone-welcome"><p class="eyebrow">CAMPUS ACCESS</p><h2>Hi, ' + esc(currentUser.name.split(' ')[0]) + '.</h2><p>Ready for your next visit?</p></div>' +
    '<section class="pass-card"><span class="inverse-icon">' + icon('mark') + '</span><h3>Your access pass</h3><p>Generate a one-time QR at the entrance.</p>' +
    btn('Get access QR', 'mobile-tab', 'light wide', itemId('pass'), 'scan') + '</section><section class="phone-section"><div class="panel-title"><h3>Recent activity</h3>' +
    btn('See all', 'mobile-tab', 'quiet compact', itemId('history')) + '</div>' + (events[0] ? statusLine(events[0]) : empty('Your recent attempts will appear here.')) + '</section>';
}

function phoneBookings() {
  return '<div class="phone-welcome"><h2>Room bookings</h2><p>Reserve a room in an authorized facility.</p></div><section class="phone-section"><h3>Find a room</h3>' +
    state.rooms.filter((item) => item.book).map((item) => '<article class="room-card"><div><strong>' + esc(item.name) + '</strong><small>' +
      esc(facility(item.facility)) + ' · ' + esc(item.number) + ' · ' + item.capacity + ' seats</small></div>' +
      (user().permissions.includes(item.facility) && item.open ? btn('View slots', 'book-slots', 'secondary compact', itemId(item.id)) : badge('Unavailable')) + '</article>').join('') +
    '</section><section class="phone-section"><h3>My bookings</h3>' + (state.bookings.some((item) => item.userId === user().id) ? state.bookings.filter((item) => item.userId === user().id)
      .map((item) => '<article class="room-card"><div><strong>' + esc(room(item.roomId)?.name) + '</strong><small>' + esc(slots.find((slot) => slot.id === item.slot).label) +
      '</small></div>' + badge(item.cancelled ? 'Cancelled' : 'Confirmed') + (item.cancelled ? '' : btn('Cancel', 'cancel-booking', 'quiet compact', itemId(item.id))) + '</article>').join('') :
      empty('You have no bookings yet.')) + '</section>';
}

function entranceOptions(selected) {
  return state.rooms.map((item) => '<option value="' + item.id + '"' + (selected === item.id ? ' selected' : '') + '>' + esc(item.entry + ' · ' + item.name) + '</option>').join('');
}

function mobilePass() {
  const token = latestToken();
  const onScreen = token && !token.usedAt && token.expiresAt > Date.now();
  const event = state.events.find((item) => item.userId === userId && item.roomId === (token?.roomId || roomId));
  return '<div class="phone-welcome"><h2>Access QR</h2><p>Select the entrance you plan to use.</p></div><section class="phone-section qr-section"><label>Entrance<select id="mobile-entrance">' +
    entranceOptions(roomId) + '</select></label><div class="qr-view" id="qr-view">' + (onScreen ? '<div class="qr-image" id="qr-image"></div>' : '<span class="qr-placeholder">' + icon('scan') + '</span>') +
    '</div><p id="qr-timer" class="qr-timer" aria-live="off">' + (onScreen ? 'Expires in ' + safeSeconds(token.expiresAt) + 's' : token?.usedAt ? 'Pass used' : token ? 'Pass expired' : 'Ready to generate') +
    '</p><p class="muted">The door checks your permission and any required booking when you scan.</p>' + btn(onScreen ? 'Generate a new QR' : 'Verify & generate QR', 'biometric-prompt', 'primary wide', '', 'shield') +
    (onScreen ? btn('Copy demo code', 'copy-code', 'secondary wide') : '') + '</section><section class="phone-section"><h3>Latest result at this entrance</h3>' +
    (event ? statusLine(event) : empty('Present the QR to the door simulator.')) + '</section>';
}

function mobileProfile() {
  const currentUser = user();
  return '<div class="phone-welcome"><h2>My profile</h2><p>' + esc(currentUser.email) + '</p></div><section class="phone-section"><h3>Facility permissions</h3>' +
    (currentUser.permissions.map((id) => '<div class="list-row"><strong>' + esc(facility(id)) + '</strong>' + badge('Granted') + '</div>').join('') ||
      empty('No facility permissions assigned.')) + '</section><section class="phone-section"><h3>Demo device</h3><p>' +
    (currentUser.biometric ? 'This sample device can issue access passes after a simulated biometric check.' : 'Enable the sample device to generate an access pass.') + '</p>' +
    btn(currentUser.biometric ? 'Disable demo biometrics' : 'Enable demo biometrics', 'device', 'secondary wide') + '</section><section class="phone-section">' +
    btn('Sign out', 'mobile-logout', 'secondary wide') + '</section>';
}

function mobilePage() {
  let content;
  const application = person(applicationId);
  if (!activeUser()) content = '<div class="phone-welcome"><h2>Welcome to Gatehouse</h2><p>Choose an approved sample account to continue.</p></div><section class="phone-section">' +
    (application ? '<p>Application status ' + badge(application.status) + '</p>' : user() ? '<p>Account status ' + badge(user().status) + '</p>' : '') +
    '<form data-form="mobile-login" class="stack"><label>Sample account<select name="account">' + state.users.filter((item) => item.status === 'Active').map((item) =>
      '<option value="' + esc(item.id) + '">' + esc(item.name) + '</option>').join('') + '</select></label><button type="submit" class="button primary wide">Continue as sample user</button></form>' +
    btn('Submit sample registration', 'registration', 'secondary wide') + '</section>';
  else if (mobileSection === 'rooms') content = phoneBookings();
  else if (mobileSection === 'pass') content = mobilePass();
  else if (mobileSection === 'profile') content = mobileProfile();
  else if (mobileSection === 'history') content = '<div class="phone-welcome"><h2>Access history</h2><p>Review your entry decisions and their reasons.</p></div><section class="phone-section">' +
    (state.events.filter((event) => event.userId === userId).map(statusLine).join('') || empty('No access attempts yet.')) + '</section>';
  else content = mobileHome();
  const nav = activeUser() ? tabs([['home', 'Home', 'home'], ['rooms', 'Rooms', 'book'], ['pass', 'Pass', 'mark'], ['history', 'History', 'history'], ['profile', 'Profile', 'user']], mobileSection, 'mobile-tab', 'phone-nav') : '';
  return '<div class="mobile-layout"><aside class="mobile-description"><p class="eyebrow">STUDENT WORKSPACE</p><h1>Gatehouse<br><em>on mobile.</em></h1><p>Reserve a study space, generate a pass, and see your access decision on your phone.</p>' +
    '<p class="context-note">' + icon('phone') + ' Responsive mobile web prototype</p><a class="button secondary" href="#door">Open door simulator</a></aside>' +
    '<section class="phone" aria-label="Mobile user app"><div class="phone-brand">' + icon('mark') + '<strong>Gatehouse</strong><span>Demo</span></div><div class="phone-body">' +
    content + '</div>' + nav + '</section></div>';
}

function scannerPage() {
  const selected = room(doorId);
  const latest = state.events.find((event) => event.roomId === doorId);
  return '<div class="door-layout">' + header('Door simulator', 'Scan a mobile access pass and observe the authorization decision and lock state.') +
    '<div class="door-grid"><section class="panel scanner"><div class="panel-title"><h2>QR reader</h2>' + badge(shared ? 'Shared demo' : 'Local demo') + '</div>' +
    '<label>Simulated entrance<select id="door-entrance">' + entranceOptions(doorId) + '</select></label>' +
    '<div class="camera-area" id="camera-area"><div class="scan-frame">' + icon('scan') + '</div><span>Camera preview</span><video id="camera-video" muted playsinline hidden></video></div>' +
    '<div class="actions">' + btn('Start camera', 'camera', 'primary', '', 'scan') + btn('Stop camera', 'stop-camera', 'secondary') + '</div>' +
    '<form class="stack scanner-form" data-form="scan"><label>Demo credential<input name="code" id="scan-code" placeholder="Paste a copied code or use the latest pass" autocomplete="off" maxlength="160"></label>' +
    '<label>Scan scenario<select name="scenario"><option value="normal">Normal verification</option><option value="timeout">Simulate verification timeout</option><option value="unreadable">Simulate unreadable QR</option><option value="mismatch">Simulate mismatched response</option></select></label>' +
    '<div class="actions"><button class="button primary" type="submit"' + (scannerBusy ? ' disabled' : '') + '>' + (scannerBusy ? 'Verifying…' : 'Simulate scan') +
    '</button>' + btn('Use latest pass', 'fill-code', 'secondary') + '</div></form></section>' +
    '<div><section class="panel lock-panel"><div class="lock-icon" id="lock-icon"></div><p class="eyebrow">SIMULATED LOCK</p><h2 id="lock-state" aria-live="polite"></h2>' +
    '<p>' + esc(selected.entry) + '</p><small id="lock-time"></small></section><section class="panel"><h2>Latest decision</h2>' +
    (latest ? statusLine(latest) : empty('Awaiting a scan at this entrance.')) + '</section></div></div></div>';
}

function render() {
  const current = route();
  topbar.innerHTML = '<div class="topbar-inner"><a class="brand" href="#project"><span class="brand-icon">' + icon('mark') + '</span>Gatehouse</a>' +
    '<nav class="site-nav" aria-label="Prototype views">' + [['project', 'Project'], ['admin', 'Admin web'], ['mobile', 'Mobile app'], ['door', 'Door simulator']].map(([id, label]) =>
      '<a href="#' + id + '"' + (id === current ? ' aria-current="page"' : '') + '>' + label + '</a>').join('') + '</nav><span class="demo-label">' +
    (shared ? 'Shared demo' : 'Prototype') + '</span></div>';
  const oldDoorForm = current === 'door' ? main.querySelector('[data-form="scan"]') : null;
  const scanDraft = oldDoorForm ? new FormData(oldDoorForm) : null;
  const doorwayChanged = renderedDoorId !== doorId;
  renderedDoorId = current === 'door' ? doorId : null;
  main.className = 'view-' + current;
  main.innerHTML = ({ project: landing, admin: adminPage, mobile: mobilePage, door: scannerPage })[current]();
  if (scanDraft && !doorwayChanged) {
    const form = main.querySelector('[data-form="scan"]');
    form.elements.code.value = scanDraft.get('code') || '';
    form.elements.scenario.value = scanDraft.get('scenario') || 'normal';
  }
  const qrElement = document.querySelector('#qr-image');
  if (qrElement && latestToken()) {
    const qr = qrcode(0, 'M');
    qr.addData(codeFor(latestToken()));
    qr.make();
    qrElement.innerHTML = qr.createSvgTag({ cellSize: 5, margin: 20, scalable: true });
    qrElement.setAttribute('role', 'img');
    qrElement.setAttribute('aria-label', 'Scannable demo access QR');
  }
  timers();
}

function timers() {
  const lockState = document.querySelector('#lock-state');
  if (lockState) {
    const time = safeSeconds(state.doors[doorId]?.until || 0);
    const status = time ? 'Unlocked' : 'Locked';
    if (lockState.textContent !== status) {
      lockState.textContent = status;
      document.querySelector('#lock-icon').innerHTML = icon(time ? 'open' : 'lock');
      document.querySelector('.lock-panel').classList.toggle('unlocked', !!time);
    }
    document.querySelector('#lock-time').textContent = time ? 'Relocking in ' + time + 's' : 'Waiting for valid approval';
  }
  const timer = document.querySelector('#qr-timer');
  const token = latestToken();
  if (timer && token && document.querySelector('#qr-image')) {
    if (safeSeconds(token.expiresAt) === 0 && !dialog.open) render();
    else timer.textContent = 'Expires in ' + safeSeconds(token.expiresAt) + 's';
  }
}

function stopCamera() {
  camera?.getTracks().forEach((track) => track.stop());
  camera = null;
  const video = document.querySelector('#camera-video');
  if (video) {
    video.srcObject = null;
    video.hidden = true;
  }
}

async function runScan(code, scenario = 'normal') {
  if (scannerBusy) return;
  if (!code && scenario === 'normal') throw new Error('Scan or enter a demo credential, or choose an error scenario.');
  const selected = doorId;
  stopCamera();
  scannerBusy = true;
  render();
  try {
    const decision = await mutate('scan', { code, roomId: selected, scenario });
    notify(decision.status + ' — ' + decision.reason);
  } finally {
    scannerBusy = false;
    render();
  }
}

async function startCamera() {
  if (camera) return;
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera scanning requires HTTPS or localhost. You can paste a demo code instead.');
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
  const video = document.querySelector('#camera-video');
  if (!video || camera) return stream.getTracks().forEach((track) => track.stop());
  camera = stream;
  video.srcObject = camera;
  video.hidden = false;
  try { await video.play(); }
  catch (err) { stopCamera(); throw err; }
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  async function read() {
    if (camera !== stream) return;
    if (video.readyState >= 2 && video.videoWidth) {
      canvas.width = Math.min(video.videoWidth, 700);
      canvas.height = Math.round(video.videoHeight * canvas.width / video.videoWidth);
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const result = jsQR(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
      if (result?.data) return runScan(result.data).catch((err) => notify(err.message));
    }
    setTimeout(read, 180);
  }
  read();
}

async function complete(action, values, message) {
  const result = await mutate(action, values);
  if (dialog.open) dialog.close();
  render();
  if (message) notify(message);
  return result;
}

document.addEventListener('click', async (event) => {
  const control = event.target.closest('[data-action]');
  if (!control) return;
  const { action, id, facility: facilityId, slot } = control.dataset;
  try {
    switch (action) {
      case 'close': dialog.close(); break;
      case 'admin-tab': adminSection = id; render(); break;
      case 'mobile-tab': mobileSection = id; render(); break;
      case 'filter': filter = id; render(); break;
      case 'admin-login': adminActive = true; sessionStorage.setItem('gatehouse-admin', 'active'); render(); break;
      case 'admin-logout': adminActive = false; sessionStorage.removeItem('gatehouse-admin'); render(); break;
      case 'mobile-logout': userId = ''; tokenId = null; sessionStorage.setItem('gatehouse-user', ''); render(); break;
      case 'review': {
        const applicant = person(id);
        openDialog('Review application', '<p><strong>' + esc(applicant.name) + '</strong><br>' + esc(applicant.email) + '</p>' + badge(applicant.status) +
          (applicant.status === 'Pending' ? '<p>Identity exhibit: synthetic campus ID record. This sample contains no personal document.</p><div class="actions">' +
          btn('Approve application', 'approve', 'primary', itemId(id)) + btn('Reject application', 'reject', 'secondary', itemId(id)) + '</div>' : ''));
        break;
      }
      case 'approve': case 'reject': await complete('review', { userId: id, status: action === 'approve' ? 'Active' : 'Rejected' }, 'Application decision saved.'); break;
      case 'account': await complete('account', { userId: id }, 'Account status updated.'); break;
      case 'permission': await complete('permission', { userId: id, facility: facilityId }, 'Facility permission updated.'); break;
      case 'room': await complete('room', { roomId: id }, 'Entrance availability updated.'); break;
      case 'device': await complete('biometric', { userId }, 'Demo device updated.'); break;
      case 'book-slots':
        openDialog('Reserve ' + esc(room(id).name), slots.map((item) => '<div class="list-row"><div><strong>' + item.label + '</strong><small>' + item.time +
          '</small></div>' + (state.bookings.some((b) => b.roomId === id && b.slot === item.id && !b.cancelled) ? badge('Booked') :
          btn('Reserve', 'book-confirm', 'primary compact', itemId(id) + ' data-slot="' + item.id + '"')) + '</div>').join(''));
        break;
      case 'book-confirm': await complete('booking', { userId, roomId: id, slot }, 'Room booking confirmed.'); break;
      case 'cancel-booking':
        openDialog('Cancel this booking?', '<p>The time slot will become available again.</p><div class="actions">' +
          btn('Cancel booking', 'confirm-cancel', 'primary', itemId(id)) + btn('Keep booking', 'close', 'secondary') + '</div>'); break;
      case 'confirm-cancel': await complete('cancel', { userId, bookingId: id }, 'Booking cancelled.'); break;
      case 'registration':
        openDialog('Sample registration', '<p>Use a fictitious name and an example.test email. A synthetic identity record is attached for review.</p>' +
          '<form data-form="register" class="stack"><label>Sample name<input name="name" required maxlength="60" placeholder="Taylor Example"></label>' +
          '<label>Sample email<input name="email" type="email" required maxlength="80" placeholder="taylor@example.test"></label><button class="button primary" type="submit">Submit application</button></form>'); break;
      case 'biometric-prompt':
        if (!user()?.biometric) throw new Error('Enable demo biometrics in Profile first.');
        openDialog('Simulate biometric check', '<p>Choose an outcome for the sample device. The prototype does not request real biometric data.</p><div class="actions">' +
          btn('Simulate success', 'bio-pass', 'primary') + btn('Simulate failure', 'bio-fail', 'secondary') + btn('Cancel verification', 'bio-cancel', 'quiet') + '</div>'); break;
      case 'bio-pass': {
        const token = await mutate('issue', { userId, roomId, biometric: 'demo-pass' });
        tokenId = token.id;
        dialog.close();
        clearNotice();
        render();
        break;
      }
      case 'bio-fail': case 'bio-cancel':
        dialog.close();
        notify(action === 'bio-fail' ? 'Biometric check failed. No new pass was issued.' : 'Biometric check cancelled. No new pass was issued.');
        break;
      case 'copy-code':
        try { await navigator.clipboard.writeText(codeFor(latestToken())); notify('Demo credential copied.'); }
        catch { openDialog('Copy demo credential', '<label>Credential<input readonly value="' + esc(codeFor(latestToken())) + '" onclick="this.select()"></label>'); }
        break;
      case 'fill-code': {
        const selectedDoor = doorId;
        const form = control.form;
        const submit = form.querySelector('[type="submit"]');
        scannerBusy = true;
        submit.disabled = true;
        control.disabled = true;
        try {
          if (shared) {
            const response = await fetch('api/state', { cache: 'no-store' });
            if (!response.ok) throw new Error('The demo server is unavailable.');
            state = (await response.json()).state;
          } else state = loadState();
          if (route() !== 'door' || doorId !== selectedDoor) break;
          const recent = state.tokens.find((item) => item.roomId === selectedDoor);
          if (!recent) throw new Error('Generate a mobile pass for this entrance first.');
          document.querySelector('#scan-code').value = codeFor(recent);
        } finally {
          scannerBusy = false;
          submit.disabled = false;
          control.disabled = false;
          if (route() === 'door') render();
        }
        break;
      }
      case 'camera': await startCamera(); break;
      case 'stop-camera': stopCamera(); break;
      case 'reset-prompt':
        openDialog('Reset this demo?', '<p>All prototype changes in the current demo will be replaced by the sample records.</p><div class="actions">' +
          btn('Reset demo', 'reset', 'primary') + btn('Keep changes', 'close', 'secondary') + '</div>'); break;
      case 'reset':
        userId = 'student';
        applicationId = null;
        tokenId = null;
        sessionStorage.setItem('gatehouse-user', userId);
        sessionStorage.removeItem('gatehouse-application');
        await complete('reset', {}, 'Demo reset.');
        break;
    }
  } catch (err) { notify(err.message); }
});

document.addEventListener('submit', async (event) => {
  const form = event.target;
  if (!form.dataset.form) return;
  event.preventDefault();
  const fields = Object.fromEntries(new FormData(form));
  const submit = form.querySelector('[type="submit"]');
  submit.disabled = true;
  try {
    if (form.dataset.form === 'policy') await complete('policy', fields, 'Demo policies saved.');
    if (form.dataset.form === 'scan') await runScan(fields.code, fields.scenario);
    if (form.dataset.form === 'register') {
      const applicant = await mutate('register', fields);
      applicationId = applicant.id;
      sessionStorage.setItem('gatehouse-application', applicationId);
      dialog.close();
      render();
      notify('Registration submitted for review.');
    }
    if (form.dataset.form === 'mobile-login') {
      if (person(fields.account)?.status !== 'Active') throw new Error('Choose an approved sample account.');
      userId = fields.account;
      sessionStorage.setItem('gatehouse-user', userId);
      tokenId = null;
      mobileSection = 'home';
      render();
    }
  } catch (err) { notify(err.message); }
  finally { submit.disabled = false; }
});

document.addEventListener('change', (event) => {
  if (event.target.id === 'mobile-entrance') { roomId = event.target.value; tokenId = null; render(); }
  if (event.target.id === 'door-entrance') { stopCamera(); doorId = event.target.value; render(); }
});
window.addEventListener('hashchange', () => {
  if (location.hash === '#main') return main.focus();
  stopCamera();
  if (dialog.open) dialog.close();
  render();
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
});
window.addEventListener('storage', (event) => {
  if (shared || event.key !== stateKey) return;
  state = loadState();
  if (!dialog.open && !scannerBusy && !camera && !document.activeElement.matches('input, select')) render();
});

render();
if (location.protocol !== 'file:') fetch('api/state').then(async (response) => {
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return;
  state = (await response.json()).state;
  shared = true;
  render();
  setInterval(sync, 1100);
}).catch(() => {});
setInterval(timers, 250);
