const required = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
};

function getEnv() {
  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: Number(process.env.PORT || 10000),
    supabaseUrl: required('SUPABASE_URL'),
    supabaseServiceRoleKey: required('SUPABASE_SERVICE_ROLE_KEY'),
    jwtSecret: required('JWT_SECRET'),
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    adminEmail: required('ADMIN_EMAIL').toLowerCase(),
    adminPasswordHash: required('ADMIN_PASSWORD_HASH'),
    // Google Authenticator step on admin login. Off by default (email + password only); set ADMIN_MFA_REQUIRED=true to enforce it.
    adminMfaRequired: String(process.env.ADMIN_MFA_REQUIRED || '').toLowerCase() === 'true',
    googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
    resendApiKey: process.env.RESEND_API_KEY || '',
    resendFromEmail: process.env.RESEND_FROM_EMAIL || 'DHENORA <support@dhenora.in>',
    whatsappPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
    whatsappAccessToken: process.env.WHATSAPP_ACCESS_TOKEN || '',
    whatsappBusinessAccountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '',
    whatsappApiVersion: process.env.WHATSAPP_API_VERSION || 'v23.0',
    ga4MeasurementId: process.env.GA4_MEASUREMENT_ID || '',
    ga4ApiSecret: process.env.GA4_API_SECRET || '',
    metaPixelId: process.env.META_PIXEL_ID || '',
    openaiApiKey: process.env.OPENAI_API_KEY || '',
    gstin: process.env.GSTIN || '',
    gstInvoicePrefix: process.env.GST_INVOICE_PREFIX || 'DHN',
    // Optional shared secret for a trusted edge proxy. Not used in the Vercel -> Render deployment.
    edgeSharedSecret: (process.env.EDGE_SHARED_SECRET || '').trim(),
    // Set true on Render for the Vercel -> Render deployment so rate limits see the visitor, not Vercel's proxy.
    trustVercelClientIp: String(process.env.TRUST_VERCEL_CLIENT_IP || '').toLowerCase() === 'true',
    frontendBaseUrl: process.env.FRONTEND_BASE_URL || 'https://dhenora.in',
    frontendOrigins: (process.env.FRONTEND_ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean),
    storeLocationLatitude: process.env.STORE_LOCATION_LAT && Number.isFinite(Number(process.env.STORE_LOCATION_LAT)) ? Number(process.env.STORE_LOCATION_LAT) : 12.8171, // default: Mangaluru store (override with STORE_LOCATION_LAT)
    storeLocationLongitude: process.env.STORE_LOCATION_LNG && Number.isFinite(Number(process.env.STORE_LOCATION_LNG)) ? Number(process.env.STORE_LOCATION_LNG) : 74.8606,
    // used only when the shopper did not share a map location (default: Mangaluru city pincodes)
    localPincodes: (process.env.LOCAL_PINCODES || '575001-575030').trim(),
    localDeliveryRadiusKm: Math.max(1, Math.min(100, Number(process.env.LOCAL_DELIVERY_RADIUS_KM || 15))),
    // Browser push notifications (Web Push). Generate keys once with: npm run vapid
    vapidPublicKey: (process.env.VAPID_PUBLIC_KEY || '').trim(),
    vapidPrivateKey: (process.env.VAPID_PRIVATE_KEY || '').trim(),
    vapidSubject: (process.env.VAPID_SUBJECT || 'mailto:' + (process.env.ADMIN_EMAIL || 'admin@dhenora.in')).trim(),
    cashfreeEnv: (process.env.CASHFREE_ENV || 'sandbox').toLowerCase() === 'production' ? 'production' : 'sandbox',
    cashfreeClientId: process.env.CASHFREE_CLIENT_ID || '',
    cashfreeClientSecret: process.env.CASHFREE_CLIENT_SECRET || '',
    cashfreeWebhookSecret: process.env.CASHFREE_WEBHOOK_SECRET || '',
    cashfreeApiVersion: process.env.CASHFREE_API_VERSION || '2025-01-01',
    cashfreeReturnUrl: process.env.CASHFREE_RETURN_URL || '',
    shadowfaxEnv: (process.env.SHADOWFAX_ENV || 'sandbox').toLowerCase() === 'production' ? 'production' : 'sandbox',
    shadowfaxAuthMode: (process.env.SHADOWFAX_AUTH_MODE || 'token').toLowerCase() === 'oauth' ? 'oauth' : 'token',
    shadowfaxApiToken: process.env.SHADOWFAX_API_TOKEN || '',
    shadowfaxWebhookSecret: process.env.SHADOWFAX_WEBHOOK_SECRET || '',
    shadowfaxClientId: process.env.SHADOWFAX_CLIENT_ID || '',
    shadowfaxClientSecret: process.env.SHADOWFAX_CLIENT_SECRET || '',
    shadowfaxSupplyChain: ['regular', 'surface'].includes((process.env.SHADOWFAX_SUPPLY_CHAIN || '').toLowerCase()) ? process.env.SHADOWFAX_SUPPLY_CHAIN.toLowerCase() : '',
    shadowfaxOrderType: ['marketplace', 'warehouse'].includes((process.env.SHADOWFAX_ORDER_TYPE || '').toLowerCase()) ? process.env.SHADOWFAX_ORDER_TYPE.toLowerCase() : '',
    shadowfaxOrderService: process.env.SHADOWFAX_ORDER_SERVICE || 'Regular',
    shadowfaxReturnType: (process.env.SHADOWFAX_RETURN_TYPE || 'seller').toLowerCase() === 'origin' ? 'origin' : 'seller',
    shadowfaxPickupName: process.env.SHADOWFAX_PICKUP_NAME || '',
    shadowfaxPickupContact: process.env.SHADOWFAX_PICKUP_CONTACT || '',
    shadowfaxPickupAddress1: process.env.SHADOWFAX_PICKUP_ADDRESS1 || '',
    shadowfaxPickupAddress2: process.env.SHADOWFAX_PICKUP_ADDRESS2 || '',
    shadowfaxPickupCity: process.env.SHADOWFAX_PICKUP_CITY || '',
    shadowfaxPickupState: process.env.SHADOWFAX_PICKUP_STATE || 'Karnataka',
    shadowfaxPickupPincode: process.env.SHADOWFAX_PICKUP_PINCODE || '',
    shadowfaxPickupLatitude: process.env.SHADOWFAX_PICKUP_LATITUDE || '',
    shadowfaxPickupLongitude: process.env.SHADOWFAX_PICKUP_LONGITUDE || '',
    shadowfaxReturnName: process.env.SHADOWFAX_RETURN_NAME || '',
    shadowfaxReturnContact: process.env.SHADOWFAX_RETURN_CONTACT || '',
    shadowfaxReturnAddress1: process.env.SHADOWFAX_RETURN_ADDRESS1 || '',
    shadowfaxReturnAddress2: process.env.SHADOWFAX_RETURN_ADDRESS2 || '',
    shadowfaxReturnCity: process.env.SHADOWFAX_RETURN_CITY || '',
    shadowfaxReturnState: process.env.SHADOWFAX_RETURN_STATE || '',
    shadowfaxReturnPincode: process.env.SHADOWFAX_RETURN_PINCODE || '',
    shadowfaxDefaultHsnCode: process.env.SHADOWFAX_DEFAULT_HSN_CODE || '',
    shadowfaxSellerGstin: process.env.SHADOWFAX_SELLER_GSTIN || '',
    cloudinaryCloudName: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
    cloudinaryApiKey: (process.env.CLOUDINARY_API_KEY || '').trim(),
    cloudinaryApiSecret: (process.env.CLOUDINARY_API_SECRET || '').trim()
  };
}

module.exports = { getEnv };
