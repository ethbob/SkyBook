// Run once from the Apps Script editor and copy MAIL_SECRET from Script properties.
function initialize() {
  const properties = PropertiesService.getScriptProperties();
  if (!properties.getProperty('MAIL_SECRET')) {
    properties.setProperty('MAIL_SECRET', Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''));
  }
}

function reply(ok) {
  return ContentService.createTextOutput(JSON.stringify({ ok })).setMimeType(ContentService.MimeType.JSON);
}

function signatureMatches(payload, signature, secret) {
  if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/.test(signature)) return false;
  const expected = Utilities.computeHmacSha256Signature(payload, secret, Utilities.Charset.UTF_8)
    .map(byte => ('0' + (byte & 255).toString(16)).slice(-2)).join('');
  let difference = 0;
  for (let index = 0; index < expected.length; index++) difference |= expected.charCodeAt(index) ^ signature.charCodeAt(index);
  return difference === 0;
}

function validMessage(message) {
  return message && typeof message.to === 'string' && /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(message.to) && message.to.length <= 254
    && typeof message.subject === 'string' && message.subject.startsWith('SkyBook ') && message.subject.length <= 200 && !/[\r\n]/.test(message.subject)
    && typeof message.text === 'string' && message.text.length <= 10000
    && typeof message.idempotencyKey === 'string' && /^skybook-(guest|tickets|refund)-\d+-[A-Z0-9]{6}$/.test(message.idempotencyKey)
    && Array.isArray(message.attachments) && message.attachments.length <= 1
    && message.attachments.every(file => file && typeof file.filename === 'string' && /^SkyBook-[A-Z0-9]{6}\.pdf$/.test(file.filename)
      && typeof file.content === 'string' && file.content.length <= 4000000 && /^[A-Za-z0-9+/]+={0,2}$/.test(file.content));
}

function doPost(event) {
  let lock;
  try {
    if (!event || !event.postData || event.postData.contents.length > 4100000) return reply(false);
    const properties = PropertiesService.getScriptProperties();
    const secret = properties.getProperty('MAIL_SECRET');
    if (!secret) return reply(false);
    const { payload, signature } = JSON.parse(event.postData.contents);
    if (typeof payload !== 'string' || !signatureMatches(payload, signature, secret)) return reply(false);
    const message = JSON.parse(payload);
    if (!Number.isSafeInteger(message.sentAt) || Math.abs(Date.now() - message.sentAt) > 5 * 60 * 1000 || !validMessage(message)) return reply(false);

    lock = LockService.getScriptLock();
    if (!lock.tryLock(5000)) return reply(false);
    const deliveryKey = 'sent:' + message.idempotencyKey;
    if (properties.getProperty(deliveryKey)) return reply(true);
    if (MailApp.getRemainingDailyQuota() < 1) return reply(false);

    // Keep only recent delivery markers. No recipient, text or attachment is stored.
    const entries = properties.getProperties();
    const expiration = Date.now() - 24 * 60 * 60 * 1000;
    for (const key of Object.keys(entries)) {
      if (key.startsWith('sent:') && Number(entries[key]) < expiration) properties.deleteProperty(key);
    }
    const attachments = message.attachments.map(file => {
      const bytes = Utilities.base64Decode(file.content);
      if (bytes.length < 5 || String.fromCharCode(...bytes.slice(0, 5)) !== '%PDF-') throw new Error('Invalid PDF');
      return Utilities.newBlob(bytes, 'application/pdf', file.filename);
    });
    MailApp.sendEmail({ to: message.to, subject: message.subject, body: message.text, name: 'SkyBook', attachments });
    properties.setProperty(deliveryKey, String(Date.now()));
    return reply(true);
  } catch (error) {
    // Do not write messages, credentials, private links or attachment data to logs.
    return reply(false);
  } finally {
    if (lock && lock.hasLock()) lock.releaseLock();
  }
}
