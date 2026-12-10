// Distance helpers used by the server to decide whether an order is local or needs a confirmation call.
const { env } = require('../config/supabase');

function haversineKm(lat1, lng1, lat2, lng2) {
  const rad = (d) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * Local delivery = a known delivery location within the radius of the store.
 * An address without coordinates is local only if its pincode is in LOCAL_PINCODES; otherwise it is confirmed by phone.
 */
function pincodeIsLocal(pincode) {
  const pin = Number(String(pincode || '').replace(/\D/g, '').slice(0, 6));
  if (!Number.isInteger(pin) || pin < 100000) return false;
  return String(env.localPincodes || '').split(',').some((part) => {
    const [a, b] = part.trim().split('-').map(Number);
    return Number.isInteger(a) && (Number.isInteger(b) ? pin >= a && pin <= b : pin === a);
  });
}

function deliveryZone(address) {
  const lat = Number(address && address.lat), lng = Number(address && address.lng);
  const hasCoords = address && address.lat !== undefined && address.lat !== null && address.lat !== ''
    && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const distanceKm = hasCoords ? Number(haversineKm(env.storeLocationLatitude, env.storeLocationLongitude, lat, lng).toFixed(2)) : null;
  // exact distance wins; without coordinates fall back to the local pincode list
  const local = distanceKm !== null ? distanceKm <= env.localDeliveryRadiusKm : pincodeIsLocal(address && address.pincode);
  return { distanceKm, local, far: !local, radiusKm: env.localDeliveryRadiusKm };
}

module.exports = { haversineKm, deliveryZone, pincodeIsLocal };
