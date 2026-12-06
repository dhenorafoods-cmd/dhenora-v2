// DHENORA admin password + Google Authenticator TOTP authentication.
// Credentials are verified by the Render API; never store the admin password in frontend code.
async function doLogin() {
  const email = (document.getElementById('adminEmail')?.value || '').trim().toLowerCase();
  const password = document.getElementById('adminSecret')?.value || '';
  const err = document.getElementById('gateErr');
  const btn = document.getElementById('adminLoginBtn');
  if (err) err.textContent = '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) {
    if (err) err.textContent = 'Enter the administrator email and password.';
    return;
  }
  if (btn) { btn.disabled = true; btn.textContent = 'Signing in…'; }
  try {
    let result = await apiFetch('/admin/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, totpCode: (window.prompt('Enter your Google Authenticator 6-digit code (leave blank only during first-time setup):') || '').trim() })
    });
    if (result?.setupRequired && result?.setupToken) {
      const setup = await apiFetch('/admin/mfa/setup', {
        method: 'POST', headers: { Authorization: `Bearer ${result.setupToken}` }, body: JSON.stringify({})
      });
      window.alert(`Add DHENORA to Google Authenticator using this setup key:\n\n${setup.secret}\n\nAccount: ${email}\nIssuer: DHENORA`);
      const code = (window.prompt('Enter the 6-digit code shown in Google Authenticator to finish setup:') || '').trim();
      if (!/^\d{6}$/.test(code)) throw new Error('A valid 6-digit authenticator code is required to enable admin MFA.');
      result = await apiFetch('/admin/mfa/verify-setup', {
        method: 'POST', headers: { Authorization: `Bearer ${result.setupToken}` }, body: JSON.stringify({ totpCode: code })
      });
    }
    if (!result?.token) throw new Error('The server did not return a verified admin session.');
    sessionStorage.setItem('dhenora_admin_token', result.token);
    sessionStorage.setItem('dhenora_admin_email', result.admin?.email || email);
    document.getElementById('loginGate').style.display = 'none';
    document.getElementById('app').style.display = 'grid';
    const name = document.getElementById('sbAdminName');
    if (name) name.textContent = result.admin?.email || email;
    if (typeof initApp === 'function') initApp();
  } catch (error) {
    if (err) err.textContent = error.message || 'Admin sign-in failed.';
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Unlock Dashboard'; }
  }
}

function doLogout() {
  sessionStorage.removeItem('dhenora_admin_token');
  sessionStorage.removeItem('dhenora_admin_email');
  window.location.reload();
}
