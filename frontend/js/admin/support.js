let activeSupportTicketId = null;
async function loadSupportTickets() {
  const tbody = document.getElementById('supportTicketsTable');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="7">Loading support tickets…</td></tr>';
  try {
    const result = await apiFetch('/admin/support/tickets');
    const rows = result.tickets || [];
    tbody.innerHTML = rows.length ? rows.map(t => `<tr>
      <td class="cell-mono">${esc(t.id.slice(0,8))}</td>
      <td>${esc(t.customer_name)}<div class="cell-muted">${esc(t.customer_phone)}</div></td>
      <td>${esc(t.subject)}</td><td>${esc(t.category)}</td><td>${esc(t.status)}</td>
      <td>${fmtDate(t.created_at)}</td><td><button class="btn-secondary" data-ticket-id="${esc(t.id)}" data-subject="${esc(t.subject)}" data-status="${esc(t.status)}" onclick="openSupportTicketFromButton(this)">Open</button></td>
    </tr>`).join('') : '<tr><td colspan="7">No support tickets yet.</td></tr>';
  } catch (e) { tbody.innerHTML = `<tr><td colspan="7">${esc(e.message)}</td></tr>`; }
}
// Read values from data-* attributes: interpolating customer text into an inline onclick string is injectable
// (HTML entities are decoded before the JavaScript is parsed), and ticket subjects are customer-controlled.
function openSupportTicketFromButton(button) {
  return openSupportTicket(button.dataset.ticketId, button.dataset.subject, button.dataset.status);
}
async function openSupportTicket(id, subject, status) {
  activeSupportTicketId = id;
  document.getElementById('supportTicketDetail').style.display = 'block';
  document.getElementById('supportTicketTitle').textContent = subject;
  document.getElementById('supportTicketStatus').value = status;
  const box = document.getElementById('supportTicketMessages');
  box.textContent = 'Loading…';
  try {
    const result = await apiFetch(`/admin/support/tickets/${encodeURIComponent(id)}/messages`);
    box.innerHTML = (result.messages || []).map(m => `<div style="padding:10px;border:1px solid var(--border);border-radius:10px;"><b>${esc(m.sender_role === 'admin' ? 'DHENORA Support' : 'Customer')}</b><div>${esc(m.message)}</div><small>${fmtDateTime(m.created_at)}</small></div>`).join('');
  } catch(e) { box.textContent = e.message; }
}
async function sendSupportReply() {
  if (!activeSupportTicketId) return;
  const el = document.getElementById('supportReplyText');
  const message = el.value.trim();
  if (message.length < 2) return showToast('Enter a reply first.', true);
  try {
    await apiFetch(`/admin/support/tickets/${encodeURIComponent(activeSupportTicketId)}/messages`, { method:'POST', body:JSON.stringify({message}) });
    el.value = ''; showToast('Reply saved.'); await openSupportTicket(activeSupportTicketId, document.getElementById('supportTicketTitle').textContent, 'In progress');
  } catch(e) { showToast(e.message, true); }
}
async function updateSupportStatus() {
  if (!activeSupportTicketId) return;
  const status = document.getElementById('supportTicketStatus').value;
  try {
    await apiFetch(`/admin/support/tickets/${encodeURIComponent(activeSupportTicketId)}`, { method:'PATCH', body:JSON.stringify({status}) });
    showToast('Ticket status updated.'); await loadSupportTickets();
  } catch(e) { showToast(e.message, true); }
}
