(() => {
  const token = localStorage.getItem('dhenora_auth_token');
  const loginNotice = document.getElementById('loginNotice');
  const newTicket = document.getElementById('newTicket');
  const ticketList = document.getElementById('ticketList');
  if (!token) { loginNotice.hidden = false; return; }
  newTicket.hidden = false; ticketList.hidden = false;
  async function api(path, options={}) {
    const response = await fetch(`${(window.DHENORA_CONFIG?.API_BASE || 'https://dhenora-api.onrender.com/api')}${path}`, {
      ...options, headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`,...(options.headers||{})}
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok) throw new Error(data.error||`Request failed (${response.status})`);
    return data;
  }
  async function loadTickets() {
    const box=document.getElementById('tickets');
    try {
      const result=await api('/support/tickets');
      box.innerHTML=(result.tickets||[]).map(t=>`<div class="ticket-row"><b>${escapeHtml(t.subject)}</b><div class="muted">${escapeHtml(t.category)} · ${escapeHtml(t.status)} · ${new Date(t.created_at).toLocaleString()}</div><div class="muted">Ticket ${escapeHtml(t.id)}</div></div>`).join('') || '<p>No tickets yet.</p>';
    } catch(e) { box.textContent=e.message; }
  }
  function escapeHtml(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  document.getElementById('submitTicket').addEventListener('click',async()=>{
    const btn=document.getElementById('submitTicket'), msg=document.getElementById('formMessage');
    btn.disabled=true; msg.textContent='Submitting…';
    try {
      const result=await api('/support/tickets',{method:'POST',body:JSON.stringify({
        subject:document.getElementById('subject').value,
        category:document.getElementById('category').value,
        message:document.getElementById('message').value
      })});
      msg.textContent=`Ticket created: ${result.ticket.id}`;
      document.getElementById('subject').value='';document.getElementById('message').value='';
      await loadTickets();
    } catch(e) { msg.textContent=e.message; }
    finally {btn.disabled=false;}
  });
  loadTickets();
})();
