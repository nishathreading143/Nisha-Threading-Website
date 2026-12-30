// Paste into a PRIVATE Google Apps Script project belonging to the salon's Google account.
// Requires the OAuth scopes listed in appsscript.json and access to the Firebase project.
const DATABASE = 'https://nisha-threading-website-default-rtdb.firebaseio.com';
const OWNER_EMAIL = 'nishathreading143@gmail.com';
const CALENDAR = 'https://nishathreading143.github.io/Nisha-Threading-Website/#contact';
const SERVICES = ['Eyebrows threading','Upper lip','Lower lip','Forehead','Sideburns','Cheeks','Chin','Neck','Full face threading',"Women's haircut",'Hair trim','Layer haircut','Hair styling','Root touch-up with wash','Root touch-up without wash','Basic eyelashes','Hybrid lash extensions','Volume lash extensions','Mega volume lash extensions','Wispy lash extensions','Cat-eye lash extensions','All other eyelash styles','Microblading','Powder brows','Ombre brows','Combination brows','Nano brows','Permanent eyebrow tattoo','Color Corrections','Eyebrow tattoo removal','Full arms','Half arms','Full legs','Half legs','Underarms','Bikini','Brazilian','Full body','Basic facial','Deep cleansing facial','Hydrating facial','Anti-aging facial','Brightening facial','Eyebrow lamination','Eyebrow tinting','Lamination + tint + eyebrow threading','Brow Mapping + Eyebrow Threading'];

function firebaseRead(path, query) {
  const url = DATABASE + '/' + path + '.json' + (query ? '?' + query : '');
  const response = UrlFetchApp.fetch(url, {
    method: 'get',
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    muteHttpExceptions: true
  });
  if (response.getResponseCode() !== 200) throw new Error('Firebase returned HTTP ' + response.getResponseCode() + '. Confirm the signed-in Google account has access to the Firebase project and the OAuth scopes are authorized.');
  return JSON.parse(response.getContentText());
}

// Run once. This verifies Firebase access, initializes a watermark for new requests,
// and installs one 5-minute trigger. Re-running will not reset existing progress.
function setupAppointmentAlerts() {
  firebaseRead('schedulerV1/requests', 'orderBy=' + encodeURIComponent(JSON.stringify('createdAt')) + '&limitToLast=1');
  const properties = PropertiesService.getScriptProperties();
  if (!properties.getProperty('cursorMs')) {
    properties.setProperties({ cursorMs: String(Date.now()), cursorId: '' });
  }
  const existing = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'checkNewAppointments');
  if (!existing.length) ScriptApp.newTrigger('checkNewAppointments').timeBased().everyMinutes(5).create();
  console.log('Appointment alerts trigger is installed. Run sendTestAlert to test your email.');
}

// Run manually to check email delivery. Does not create a reservation.
function sendTestAlert() {
  firebaseRead('schedulerV1/requests', 'orderBy=' + encodeURIComponent(JSON.stringify('createdAt')) + '&limitToLast=1');
  MailApp.sendEmail(OWNER_EMAIL, 'Nisha’s Threading — scheduling alert test',
    'Your Google Apps Script email test was successful. New appointment requests will appear in your owner calendar: ' + CALENDAR);
}

// Authorized trigger. A lock prevents concurrent trigger runs; the saved cursor avoids
// duplicate alerts under normal operation. A crash after sending and before saving can duplicate one alert.
function checkNewAppointments() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    const properties = PropertiesService.getScriptProperties();
    const cursorMs = Number(properties.getProperty('cursorMs'));
    if (!Number.isFinite(cursorMs) || cursorMs <= 0) throw new Error('Run setupAppointmentAlerts first.');
    const cursorId = properties.getProperty('cursorId') || '';
    const q = 'orderBy=' + encodeURIComponent(JSON.stringify('createdAt')) + '&startAt=' + encodeURIComponent(JSON.stringify(cursorMs));
    const data = firebaseRead('schedulerV1/requests', q) || {};
    const rows = Object.entries(data).filter(([id,r]) => r && Number.isFinite(r.createdAt) && (r.createdAt > cursorMs || r.createdAt === cursorMs && id > cursorId)).sort((a,b) => a[1].createdAt - b[1].createdAt || a[0].localeCompare(b[0]));
    let remaining = MailApp.getRemainingDailyQuota();
    for (const [id,r] of rows) {
      // Owner-entered appointments are already known to the owner. Advance the cursor without an email.
      if (r.source === 'manual') { properties.setProperties({cursorMs:String(r.createdAt),cursorId:id}); continue; }
      if (remaining <= 0) break;
      const service = SERVICES[Number(String(r.service).slice(1))] || 'Salon service';
      const when = Utilities.formatDate(new Date(r.start), 'America/Los_Angeles', 'EEE, MMM d, yyyy h:mm a z');
      const text = 'New appointment request\n\nService: ' + service + '\nTime: ' + when + '\nDuration: ' + r.duration + ' minutes\nCurrent status: ' + r.status + '\n\nReview and approve or decline in your private owner calendar:\n' + CALENDAR + '\n\nNo customer personal details are included in this alert.';
      MailApp.sendEmail(OWNER_EMAIL, 'New appointment request | Nisha’s Threading', text);
      properties.setProperties({cursorMs:String(r.createdAt),cursorId:id});
      remaining--;
    }
  } finally { lock.releaseLock(); }
}
