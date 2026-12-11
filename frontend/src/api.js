const API_BASE = "/api";

async function req(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options);
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { detail: text };
  }
  if (!res.ok) {
    throw new Error(data?.detail || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  health: () => req("/health"),
  listKantas: () => req("/kantas"),
  getSettings: (kantaId) => req(`/kantas/${kantaId}/settings`),
  patchSettings: (kantaId, body) =>
    req(`/kantas/${kantaId}/settings`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  replaceRates: (kantaId, rates) =>
    req(`/kantas/${kantaId}/rates`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rates }),
    }),
  getBeacon: (kantaId) => req(`/kantas/${kantaId}/beacon`),
  getAudit: (kantaId) => req(`/kantas/${kantaId}/audit`),

  listParties: (kantaId) => req(`/kantas/${kantaId}/parties`),
  createParty: (kantaId, body) =>
    req(`/kantas/${kantaId}/parties`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  updateParty: (kantaId, partyId, body) =>
    req(`/kantas/${kantaId}/parties/${partyId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteParty: (kantaId, partyId) =>
    req(`/kantas/${kantaId}/parties/${partyId}`, { method: "DELETE" }),

  addVehicle: (kantaId, partyId, body) =>
    req(`/kantas/${kantaId}/parties/${partyId}/vehicles`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  updateVehicle: (kantaId, plateKey, body) =>
    req(`/kantas/${kantaId}/vehicles/${encodeURIComponent(plateKey)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deleteVehicle: (kantaId, plateKey) =>
    req(`/kantas/${kantaId}/vehicles/${encodeURIComponent(plateKey)}`, {
      method: "DELETE",
    }),

  postPayment: (kantaId, partyId, body) =>
    req(`/kantas/${kantaId}/parties/${partyId}/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  whatsappPreview: (kantaId, partyId, lang) =>
    req(`/kantas/${kantaId}/parties/${partyId}/whatsapp-preview?lang=${encodeURIComponent(lang)}`),
  whatsappConfirm: (kantaId, partyId, body) =>
    req(`/kantas/${kantaId}/parties/${partyId}/whatsapp-confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),

  listWeighEvents: (kantaId, params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "" && v !== false) {
        qs.set(k, String(v));
      }
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return req(`/kantas/${kantaId}/weigh-events${suffix}`);
  },
  weighVehicle: (kantaId, formData) =>
    req(`/kantas/${kantaId}/weigh`, { method: "POST", body: formData }),
  resolveWeighEvent: (kantaId, ticketId, body) =>
    req(`/kantas/${kantaId}/weigh-events/${encodeURIComponent(ticketId)}/resolve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  verifyTicket: (ticketId) => req(`/verify/${encodeURIComponent(ticketId)}`),
  listSamples: () => req("/demo/samples"),
};
