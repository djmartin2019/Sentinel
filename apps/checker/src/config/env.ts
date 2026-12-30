// Read lazily: index.ts loads the root .env at startup, and import order can
// put module top-level code ahead of that.

export type VapidConfig = {
    publicKey: string;
    privateKey: string;
    subject: string;
};

export function getVapidConfig(): VapidConfig | null {
    const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
    const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
    const subject = normalizeVapidSubject(process.env.VAPID_SUBJECT);
    if (!publicKey || !privateKey || !subject) return null;
    return { publicKey, privateKey, subject };
}

/** web-push requires a mailto: or https: URL; accept a bare email too. */
export function normalizeVapidSubject(raw: string | undefined): string | null {
    const value = raw?.trim();
    if (!value) return null;
    if (/^(mailto:|https:\/\/)/i.test(value)) return value;
    if (/^[^\s@]+@[^\s@]+$/.test(value)) return `mailto:${value}`;
    return value; // let web-push report anything else
}
