/**
 * Email through Brevo's HTTP API. HTTP rather than SMTP, because Render's free plan
 * blocks the SMTP ports.
 *
 * Settings: BREVO_API_KEY, MAIL_FROM (a sender confirmed in Brevo), MAIL_FROM_NAME.
 * Without them, development prints the email in the terminal. Tests read `outbox`.
 */
const ApiError = require('./ApiError');

const outbox = [];

const brevoConfigured = () => Boolean(process.env.BREVO_API_KEY && process.env.MAIL_FROM);

// Whether a code can reach anyone. A live server without Brevo cannot send.
const emailAvailable = () => brevoConfigured() || process.env.NODE_ENV !== 'production';

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function layout({ heading, intro, code, paragraphs = [] }) {
  const para = (text) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#33333a">${escapeHtml(text)}</p>`;
  const box = code
    ? `<p style="margin:6px 0 20px;font-size:34px;font-weight:700;letter-spacing:10px;color:#121216;font-family:Consolas,monospace">${escapeHtml(code)}</p>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#f5f5f7;padding:24px;font-family:system-ui,Segoe UI,Roboto,sans-serif">
<div style="max-width:480px;margin:0 auto;background:#fff;border-radius:16px;padding:28px">
<p style="margin:0 0 6px;font-size:14px;font-weight:700;color:#ed3254">nearbi</p>
<h1 style="margin:0 0 16px;font-size:20px;color:#121216">${escapeHtml(heading)}</h1>
${intro ? para(intro) : ''}${box}${paragraphs.map(para).join('')}
</div></body></html>`;
}

async function sendEmail({ to, subject, text, html }) {
  if (process.env.NODE_ENV === 'test') {
    outbox.push({ to, subject, text, html });
    return;
  }
  if (!brevoConfigured()) {
    if (emailAvailable()) {
      console.log(`[email not configured] To: ${to}\nSubject: ${subject}\n${text}\n`);
      return;
    }
    throw new ApiError(503, 'Email is not set up on the server yet.');
  }

  const failed = () => new ApiError(502, 'The email could not be sent right now. Please try again in a moment.');
  let res;
  try {
    res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { email: process.env.MAIL_FROM, name: process.env.MAIL_FROM_NAME || 'nearbi' },
        to: [{ email: to }],
        subject,
        textContent: text,
        htmlContent: html,
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    console.error('Email send failed:', err.message);
    throw failed();
  }
  if (!res.ok) {
    console.error(`Email send failed (${res.status}): ${(await res.text().catch(() => '')).slice(0, 300)}`);
    throw failed();
  }
}

const clientUrl = () => process.env.CLIENT_URL.split(',')[0].trim().replace(/\/+$/, '');

async function sendVerificationEmail(to, token) {
  const link = `${clientUrl()}/verify-email?token=${token}`;
  await sendEmail({
    to,
    subject: 'Verify your email',
    text: `Open this link to verify your nearbi account:\n${link}`,
    html: layout({ heading: 'Verify your email', intro: 'Open this link to verify your nearbi account:', paragraphs: [link] }),
  });
}

module.exports = { sendEmail, sendVerificationEmail, layout, outbox, emailAvailable };
