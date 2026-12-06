// ==========================================
// DHENORA SUPABASE CLIENT
// ==========================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// 🚨 IMPORTANT: Replace these two strings with your actual credentials!
// You can find them in your Supabase Dashboard -> Project Settings -> API
const SUPABASE_URL = 'https://hczkkftfyndparnsbxqn.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhjemtrZnRmeW5kcGFybnNieHFuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ1ODcyNTIsImV4cCI6MjExMDE2MzI1Mn0.bDtu89GOM0qgiy_FLa-L7wpC3f-LmG4mbqv-JhBVluU';

// Check if the user forgot to replace the placeholder text
if (SUPABASE_URL.includes('YOUR-PROJECT-ID') || SUPABASE_ANON_KEY.includes('YOUR_ANON')) {
    console.error("❌ CRITICAL ERROR: You must replace the Supabase URL and Anon Key in js/supabase-client.js");
} else {
    console.log("✅ Supabase Client Initialized successfully.");
}

// Initialize the client
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Expose it globally so your API wrapper and other files can access it via window.__supabase
window.__supabase = supabase;

// Optional: Automatically handle Auth state changes globally
supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_IN') {
        console.log("👤 User signed in:", session.user.email);
    }
    if (event === 'SIGNED_OUT') {
        console.log("🚪 User signed out.");
        // If you want to force redirect to login on sign out, uncomment below:
        // if (window.location.pathname.includes('admin')) window.location.href = '/login.html';
    }
});