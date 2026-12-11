// DHENORA admin sign-in: email + password, verified by the Render API (never store the password in frontend code).
// The Google Authenticator code is optional: the field stays hidden unless the server has ADMIN_MFA_REQUIRED=true.
let pendingSetupToken = null;
async function doLogin() {
  const email = (document.getElementById('adminEmail')?.value || '').trim().toLowerCase();
  const password = document.getElementById('adminSecret')?.value || '';
  const totp = (document.getElementById('adminTotp')?.value || '').replace(/\D/g, '');
  const err = document.getElementById('gateErr');
  const btn = document.getElementById('adminLoginBtn');
  if (btn && btn.disabled) return; // already signing in
  if (err) err.textContent = '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) {
    if (err) err.textContent = 'Enter the administrator email and password.';
    return;
  }
  if (btn) { btn.disabled = true; btn.textContent = 'Signing in…'; }
  try {
    let result;
    if (pendingSetupToken) {
      // second step of first-time MFA enrolment
      if (!/^\d{6}$/.test(totp)) throw new Error('Enter the 6-digit code shown in Google Authenticator, then press Unlock again.');
      result = await apiFetch('/admin/mfa/verify-setup', {
        method: 'POST', headers: { Authorization: `Bearer ${pendingSetupToken}` }, body: JSON.stringify({ totpCode: totp })
      });
      pendingSetupToken = null;
    } else {
      result = await apiFetch('/admin/login', { method: 'POST', body: JSON.stringify({ email, password, totpCode: totp }) });
      if (result?.setupRequired && result?.setupToken) {
        const setup = await apiFetch('/admin/mfa/setup', {
          method: 'POST', headers: { Authorization: `Bearer ${result.setupToken}` }, body: JSON.stringify({})
        });
        pendingSetupToken = result.setupToken;
        window.alert(`First-time setup.\n\nAdd DHENORA to Google Authenticator with this key:\n\n${setup.secret}\n\nAccount: ${email}\nIssuer: DHENORA\n\nThen type the 6-digit code into the Authenticator field and press Unlock again.`);
        throw new Error('Type the 6-digit code from Google Authenticator and press Unlock again.');
      }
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
    // The server answers mfaRequired when ADMIN_MFA_REQUIRED=true: reveal the code field then.
    if (error && error.data && error.data.mfaRequired) {
      const field = document.getElementById('adminTotp');
      if (field) { field.style.display = ''; field.focus(); }
    }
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
