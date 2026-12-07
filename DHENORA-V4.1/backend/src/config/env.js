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
    googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
    resendApiKey: process.env.RESEND_API_KEY || '',
    resendFromEmail: process.env.RESEND_FROM_EMAIL || 'DHENORA <support@dhenora.in>',
    frontendBaseUrl: process.env.FRONTEND_BASE_URL || 'https://www.dhenora.in',
    frontendOrigins: (process.env.FRONTEND_ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean),
    storeLocationLatitude: process.env.STORE_LOCATION_LAT && Number.isFinite(Number(process.env.STORE_LOCATION_LAT)) ? Number(process.env.STORE_LOCATION_LAT) : null,
    storeLocationLongitude: process.env.STORE_LOCATION_LNG && Number.isFinite(Number(process.env.STORE_LOCATION_LNG)) ? Number(process.env.STORE_LOCATION_LNG) : null,
    localDeliveryRadiusKm: Math.max(1, Math.min(100, Number(process.env.LOCAL_DELIVERY_RADIUS_KM || 15))),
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
    shadowfaxSellerGstin: process.env.SHADOWFAX_SELLER_GSTIN || ''
  };
}

module.exports = { getEnv };
