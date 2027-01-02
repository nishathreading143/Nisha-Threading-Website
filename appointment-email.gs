// Nisha's Threading | private Google Apps Script, V3.
// Paste into the existing private Code.gs. Keep appsscript.json unchanged.
// Run enableAllAppointmentAlerts once after saving this update. No new database rules required.
// Keeps existing four event cursors and five-minute trigger; starts customer receipt cursor at activation.
const OWNER = 'nishathreading143@gmail.com';
const DB = 'https://nisha-threading-website-default-rtdb.firebaseio.com';
const SITE = 'https://nishathreading.com/';
const ZONE = 'America/Los_Angeles';
const REQUESTS = 'nt_requests_cursor';
const CANCELLATIONS = 'nt_cancellations_cursor';
const APPROVALS = 'nt_approvals_cursor';
const DECLINES = 'nt_declines_cursor';
const RECEIPTS = 'nt_receipts_cursor';
const EVENTS = [
  ['createdAt', REQUESTS, 'request'],
  ['cancelledAt', CANCELLATIONS, 'cancel'],
  ['approvedAt', APPROVALS, 'approved'],
  ['declinedAt', DECLINES, 'rejected'],
  ['createdAt', RECEIPTS, 'receipt']
];
const SERVICES = [
  "Eyebrows threading", "Upper lip", "Lower lip", "Forehead",
  "Sideburns", "Cheeks", "Chin", "Neck",
  "Full face threading", "Women's haircut", "Hair trim", "Layer haircut",
  "Hair styling", "Root touch-up with wash", "Root touch-up without wash", "Basic eyelashes",
  "Hybrid lash extensions", "Volume lash extensions", "Mega volume lash extensions", "Wispy lash extensions",
  "Cat-eye lash extensions", "All other eyelash styles", "Microblading", "Powder brows",
  "Ombre brows", "Combination brows", "Nano brows", "Permanent eyebrow tattoo",
  "Color Corrections", "Eyebrow tattoo removal", "Full arms", "Half arms",
  "Full legs", "Half legs", "Underarms", "Bikini",
  "Brazilian", "Full body", "Basic facial", "Deep cleansing facial",
  "Hydrating facial", "Anti-aging facial", "Brightening facial", "Eyebrow lamination",
  "Eyebrow tinting", "Lamination + tint + eyebrow threading", "Brow Mapping + Eyebrow Threading", "Eyelash lifting",
  "Combo: Eyelash lifting + tinting"
];

function installAppointmentAlerts() {
  requireOwner_();
  withLock_(() => {
    const now = Date.now();
    readRange_('createdAt', now, now);
    startCursor_(REQUESTS, now);
    ensureTrigger_();
    Logger.log('Automatic appointment request alerts are active.');
  });
}

function enableAllAppointmentAlerts() {
  requireOwner_();
  withLock_(() => {
    const now = Date.now();
    // Verify ALL four indexes first. Avoid enabling only part of the upgrade
    // if the live rules have not been published yet.
    [...new Set(EVENTS.map(([field]) => field))].forEach(field => readRange_(field, now, now));
    EVENTS.forEach(([, property]) => startCursor_(property, now));
    ensureTrigger_();
    Logger.log('Appointment requests, customer receipts, cancellations, approvals and declines are active.');
  });
}

function enableCancellationAlerts() {
  requireOwner_();
  withLock_(() => {
    const now = Date.now();
    readRange_('createdAt', now, now);
    readRange_('cancelledAt', now, now);
    startCursor_(REQUESTS, now);
    startCursor_(CANCELLATIONS, now);
    ensureTrigger_();
    Logger.log('Customer cancellation alerts are active.');
  });
}

function startCursor_(property, now) {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty(property)) {
    props.setProperty(property, JSON.stringify({at: now, ids: []}));
  }
}

function ensureTrigger_() {
  if (!ScriptApp.getProjectTriggers().some(
    t => t.getHandlerFunction() === 'checkAppointmentAlerts'
  )) {
    ScriptApp.newTrigger('checkAppointmentAlerts').timeBased().everyMinutes(5).create();
  }
}

function checkAppointmentAlerts() {
  requireOwner_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const failures = [];
    for (const [field, property, type] of EVENTS) {
      try { processEvents_(field, property, type); }
      catch (err) { failures.push(type); }
    }
    if (failures.length) {
      throw new Error('Appointment alert checks failed for: ' + failures.join(', ') +
        '. Review the execution log and Firebase indexes. Unsent alerts will be retried.');
    }
  } finally { lock.releaseLock(); }
}

function processEvents_(field, property, type) {
  const props = PropertiesService.getScriptProperties();
  const saved = props.getProperty(property);
  if (!saved) return;
  const cursor = JSON.parse(saved);
  const until = Date.now() - 10000;
  if (until < cursor.at) return;
  const rows = Object.entries(readRange_(field, cursor.at, until))
    .map(([id, a]) => ({id, a, at: a && a[field]}))
    .filter(e => Number.isFinite(e.at))
    .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));

  for (const e of rows) {
    if (e.at < cursor.at ||
        (e.at === cursor.at && cursor.ids.includes(e.id))) continue;
    // A record may have been edited or cancelled since the indexed query.
    // Always re-read that exact request before preparing any message.
    if (validId_(e.id)) {
      const a = readJson_('/schedulerV1/requests/' + e.id + '.json');
      if (a && a[field] === e.at && eligible_(a, type)) {
        if (MailApp.getRemainingDailyQuota() < 1) {
          Logger.log('Daily email quota reached; pending alerts will retry.');
          return;
        }
        if (type === 'request' || type === 'cancel') {
          sendOwnerAlert_(e.id, a, type);
        } else {
          sendClientAlert_(a, type);
        }
      }
    }
    if (e.at !== cursor.at) { cursor.at = e.at; cursor.ids = []; }
    cursor.ids.push(e.id);
    // Move the checkpoint only AFTER sending or deliberately skipping the event.
    props.setProperty(property, JSON.stringify(cursor));
  }
}

function eligible_(a, type) {
  if (type === 'request') return a.source !== 'manual';
  if (type === 'cancel') return a.cancelledBy === 'member' && a.status === 'cancelled';
  // Only self-booked, verified member records; never send to manually entered
  // walk-in/phone contact addresses or to incomplete or stale approval records.
  if (a.source === 'manual' || !validEmail_(a.email) || a.email.toLowerCase() === OWNER) return false;
  if (type === 'receipt') return a.status === 'pending' && a.start > Date.now();
  if (type === 'approved') return a.status === 'approved' && a.start > Date.now() &&
    a.location && a.location.address && a.location.directions && a.location.phone;
  return type === 'rejected' && a.status === 'rejected';
}

function validId_(id) {
  return /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id);
}
function validEmail_(v) {
  return typeof v === 'string' && v.length <= 254 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(v);
}
function readRange_(field, from, to) {
  return readJson_('/schedulerV1/requests.json?orderBy=' +
    encodeURIComponent(JSON.stringify(field)) +
    '&startAt=' + from + '&endAt=' + to) || {};
}
function readJson_(suffix) {
  const response = UrlFetchApp.fetch(DB + suffix, {
    method: 'get',
    headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()},
    muteHttpExceptions: true
  });
  if (response.getResponseCode() !== 200) {
    throw new Error('Firebase read failed: HTTP ' + response.getResponseCode());
  }
  return JSON.parse(response.getContentText());
}
function service_(a) {
  return /^s\d{2}$/.test(String(a.service)) ?
    (SERVICES[Number(a.service.slice(1))] || 'See website inbox') : 'See website inbox';
}
function when_(a) {
  return Number.isFinite(a.start) ?
    Utilities.formatDate(new Date(a.start), ZONE, "EEE, MMM d, yyyy 'at' h:mm a") + ' (Pacific time)' :
    String(a.date || 'See website inbox');
}
function status_(a) {
  return {pending:'Pending approval',approved:'Approved',rejected:'Declined',cancelled:'Cancelled'}[a.status] || 'See website inbox';
}
function escape_(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, c => (
    {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]
  ));
}
function reviewUrl_(id, action) {
  // The ID is not a credential; the website still requires owner sign-in and
  // an explicit confirmation. The fragment is not sent to the web server.
  return SITE + '?emailReview=1#nt-review/' + id + '/' + action;
}
function button_(url, label, color) {
  return '<a href="' + escape_(url) + '" style="display:inline-block;margin:5px 8px 5px 0;padding:12px 18px;border-radius:8px;background:' +
    color + ';color:#fff;text-decoration:none;font-weight:bold">' + escape_(label) + '</a>';
}
function emailHtml_(title, lines, actions) {
  return '<div style="font-family:Arial,sans-serif;color:#30242b;max-width:540px;margin:auto;padding:20px;border:1px solid #efd8e0;border-radius:14px;background:#fff9fa">' +
    '<div style="color:#977448;font-size:13px;letter-spacing:1px">NISHA\'S THREADING</div><h2>' + escape_(title) + '</h2>' +
    lines.map(line => '<p style="line-height:1.6;margin:8px 0">' + escape_(line) + '</p>').join('') +
    '<div style="margin:15px 0">' + actions + '</div></div>';
}

function sendOwnerAlert_(id, a, type) {
  const title = type === 'cancel' ? 'Customer cancelled an appointment' : 'New appointment request';
  const lines = [
    'Customer: ' + String(a.name || 'Customer').slice(0, 80),
    'Service: ' + service_(a),
    'Appointment: ' + when_(a),
    'Status when checked: ' + status_(a)
  ];
  let actions = button_(SITE + '#contact', 'Open appointment dashboard', '#3a2932');
  let links = ['Manage appointments: ' + SITE + '#contact'];
  if (type === 'request' && a.status === 'pending' && a.start > Date.now()) {
    const accept = reviewUrl_(id, 'accept'), decline = reviewUrl_(id, 'decline');
    actions = button_(accept, 'Accept appointment', '#426957') +
      button_(decline, 'Decline appointment', '#7c4d59');
    lines.push('Sign in as Nisha and confirm the decision. Alternatively, open the Home Screen app and review the request in your inbox.');
    links = ['Accept: ' + accept, 'Decline: ' + decline, 'Dashboard: ' + SITE + '#contact'];
  }
  MailApp.sendEmail({to:OWNER, subject:"Nisha's Threading - " + title,
    name:"Nisha's Threading", body:[title,...lines,'',...links].join('\n'),
    htmlBody: emailHtml_(title,lines,actions)});
}
function sendClientAlert_(a, type) {
  if (type === 'receipt') {
    const title = 'We received your appointment request';
    const lines = [
      'Hello ' + String(a.name || 'there').slice(0, 80) + ',',
      "Thank you for requesting an appointment at Nisha's Threading!",
      'Service: ' + service_(a),
      'Requested appointment: ' + when_(a),
      'Status: Pending approval. Your appointment is not confirmed yet.',
      'Nisha will review your request. You will receive a separate email when it is accepted or declined.',
      'Check your website account for the latest appointment status.'
    ];
    MailApp.sendEmail({to:a.email, subject:"Nisha's Threading - Appointment request received",
      name:"Nisha's Threading", replyTo:OWNER, body:[title,...lines,'',SITE+'#contact'].join('\n'),
      htmlBody: emailHtml_(title,lines,button_(SITE+'#contact','View your request','#3a2932'))});
    return;
  }
  const approved = type === 'approved';
  const title = approved ? 'Your appointment is confirmed!' : 'Your appointment request was declined';
  const lines = [
    'Hello ' + String(a.name || 'there').slice(0, 80) + ',',
    approved ? 'Nisha has accepted your appointment.' : 'Sorry, Nisha could not confirm your requested time. Please request another appointment.',
    'Service: ' + service_(a),
    'Appointment: ' + when_(a)
  ];
  if (approved) {
    lines.push('Location: ' + a.location.address, 'Arrival instructions: ' + a.location.directions, 'Telephone: ' + a.location.phone);
  }
  lines.push('Sign in to your website account for the latest appointment status.');
  MailApp.sendEmail({to:a.email, subject:"Nisha's Threading - " + (approved?'Appointment confirmed':'Appointment request declined'),
    name:"Nisha's Threading", replyTo:OWNER, body:[title,...lines,'',SITE+'#contact'].join('\n'),
    htmlBody: emailHtml_(title,lines,button_(SITE+'#contact',approved?'View your appointment':'Request another appointment','#3a2932'))});
}
function requireOwner_() {
  if (Session.getEffectiveUser().getEmail().toLowerCase() !== OWNER)
    throw new Error('Run this project as the Nisha salon Google account.');
}
function withLock_(task) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try { return task(); } finally { lock.releaseLock(); }
}
