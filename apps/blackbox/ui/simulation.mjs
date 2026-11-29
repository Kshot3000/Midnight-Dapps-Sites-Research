export const organizations = [
  {
    id: "meridian", label: "Meridian Works", threshold: 3,
    categories: [
      { id: "procurement", label: "Procurement", targets: [{ id: "vendors", label: "Vendor approvals" }, { id: "tenders", label: "Tender review" }] },
      { id: "safety", label: "Workplace safety", targets: [{ id: "inspections", label: "Inspection process" }] },
    ],
  },
  {
    id: "cinder", label: "Cinder Logistics", threshold: 2,
    categories: [
      { id: "safety", label: "Workplace safety", targets: [{ id: "dispatch", label: "Dispatch checks" }] },
      { id: "finance", label: "Financial controls", targets: [{ id: "invoices", label: "Invoice review" }] },
    ],
  },
];

export const credentials = [
  { id: "insider-a", label: "Meridian Works · Insider A", orgId: "meridian" },
  { id: "insider-b", label: "Meridian Works · Insider B", orgId: "meridian" },
  { id: "insider-c", label: "Meridian Works · Insider C", orgId: "meridian" },
  { id: "insider-d", label: "Cinder Logistics · Insider A", orgId: "cinder" },
  { id: "insider-e", label: "Cinder Logistics · Insider B", orgId: "cinder" },
  { id: "non-member", label: "Non-member demo", orgId: null },
];

const firstIncident = { orgId: "meridian", categoryId: "procurement", targetId: "vendors" };
const keyOf = ({ orgId, categoryId, targetId }) => JSON.stringify([orgId, categoryId, targetId]);
const toHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

export class SimulationError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function describeIncident(route) {
  const org = organizations.find(({ id }) => id === route.orgId);
  const category = org?.categories.find(({ id }) => id === route.categoryId);
  const target = category?.targets.find(({ id }) => id === route.targetId);
  if (!target) throw new SimulationError("INVALID_INCIDENT", "Choose a valid organization, category, and target.");
  return { org, category, target };
}

export function verifyCredential(id) {
  const credential = credentials.find((entry) => entry.id === id && entry.orgId);
  if (!credential) throw new SimulationError("NON_MEMBER", "This sample credential has no membership in the simulated registry.");
  return { orgId: credential.orgId };
}

export async function openSimulation(seedImage) {
  const { subtle } = globalThis.crypto;
  const records = new Map();
  const vault = new Map();
  const sealHandles = new WeakMap();
  const keyHandles = new WeakMap();
  const wrappingKeys = new Map();

  function keyFor(orgId) {
    if (!wrappingKeys.has(orgId)) {
      wrappingKeys.set(orgId, subtle.generateKey({ name: "AES-KW", length: 256 }, false, ["wrapKey", "unwrapKey"]));
    }
    return wrappingKeys.get(orgId);
  }

  function snapshot(record) {
    const count = record.nullifiers.size;
    return { ...record.route, count, threshold: record.threshold, unlocked: count >= record.threshold };
  }

  async function sealEvidence(orgId, image) {
    if (!organizations.some(({ id }) => id === orgId)) {
      throw new SimulationError("NON_MEMBER", "Choose a registered sample organization.");
    }
    const key = await subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt"]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const bytes = new Uint8Array(await image.arrayBuffer());
    let ciphertext;
    try {
      ciphertext = await subtle.encrypt({ name: "AES-GCM", iv }, key, bytes);
    } finally {
      bytes.fill(0);
    }
    const capsule = await subtle.wrapKey("raw", key, await keyFor(orgId), "AES-KW");
    const pointer = toHex(new Uint8Array(await subtle.digest("SHA-256", ciphertext)));
    const handle = {};
    sealHandles.set(handle, { orgId, iv, ciphertext, capsule, pointer });
    return handle;
  }

  function addReport(route, identity, envelope, threshold) {
    const tag = keyOf(route);
    const record = records.get(tag) ?? {
      route: { ...route }, threshold, nullifiers: new Set(), pointers: [],
    };
    if (record.nullifiers.has(identity)) {
      throw new SimulationError("DUPLICATE", "This sample credential already corroborated this incident. Its count stayed the same.");
    }
    record.nullifiers.add(identity);
    record.pointers.push(envelope.pointer);
    vault.set(envelope.pointer, envelope);
    records.set(tag, record);
    return snapshot(record);
  }

  const initial = await sealEvidence(firstIncident.orgId, seedImage);
  addReport(firstIncident, "seeded-fixture", sealHandles.get(initial), 3);
  sealHandles.delete(initial);

  return {
    sealEvidence,
    submit(route, credentialId, handle) {
      const { org, category, target } = describeIncident(route);
      const { orgId } = verifyCredential(credentialId);
      if (orgId !== org.id) {
        throw new SimulationError("NON_MEMBER", "This sample credential belongs to a different organization.");
      }
      const envelope = sealHandles.get(handle);
      if (!envelope || envelope.orgId !== org.id) {
        throw new SimulationError("NO_EVIDENCE", "Scrub and encrypt an image for this organization first.");
      }
      const reference = "BB-" + toHex(crypto.getRandomValues(new Uint8Array(8))).toUpperCase();
      const selection = { orgId: org.id, categoryId: category.id, targetId: target.id };
      const incident = addReport(selection, credentialId, envelope, org.threshold);
      sealHandles.delete(handle);
      return { reference, ...incident };
    },
    monitor() {
      return {
        activeOrganizations: organizations.length,
        thresholdsReached: Array.from(records.values()).filter((record) => snapshot(record).unlocked).length,
        sponsor: "Ready",
      };
    },
    connectInvestigator(orgId) {
      if (!organizations.some(({ id }) => id === orgId)) {
        throw new SimulationError("KEY_SCOPE", "Choose an organization for the sample key.");
      }
      const handle = {};
      keyHandles.set(handle, orgId);
      return handle;
    },
    disconnectInvestigator(handle) {
      keyHandles.delete(handle);
    },
    watch(handle) {
      const orgId = keyHandles.get(handle);
      return Array.from(records.values()).filter(({ route }) => route.orgId === orgId).map(snapshot);
    },
    async decrypt(handle, route) {
      if (keyHandles.get(handle) !== route.orgId) {
        throw new SimulationError("KEY_SCOPE", "Connect the demo key for this organization.");
      }
      const record = records.get(keyOf(route));
      if (!record || !snapshot(record).unlocked) {
        throw new SimulationError("LOCKED", "The incident is still sealed.");
      }
      const key = await keyFor(route.orgId);
      return Promise.all(record.pointers.map(async (pointer) => {
        const { iv, ciphertext, capsule } = vault.get(pointer);
        const dataKey = await subtle.unwrapKey("raw", capsule, key, "AES-KW", "AES-GCM", false, ["decrypt"]);
        const png = await subtle.decrypt({ name: "AES-GCM", iv }, dataKey, ciphertext);
        return new Blob([png], { type: "image/png" });
      }));
    },
  };
}
