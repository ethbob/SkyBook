import { emailConfigured } from './sendEmail.js';
import { sendPendingTicketEmails } from './ticketEmail.js';
import { sendPendingRefundEmails } from './refundEmail.js';

export function startEmailDelivery() {
  if (!emailConfigured) return;
  let running = false;
  async function check() {
    if (running) return;
    running = true;
    try { await sendPendingTicketEmails(); }
    catch (error) { console.error('Ticket email worker:', error instanceof Error ? error.name : 'Unknown error'); }
    try { await sendPendingRefundEmails(); }
    catch (error) { console.error('Refund email worker:', error instanceof Error ? error.name : 'Unknown error'); }
    finally { running = false; }
  }
  void check();
  setInterval(check, 5000).unref();
}
