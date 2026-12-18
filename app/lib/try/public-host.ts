// Server only. Checks that a sign-in host resolves only to public internet addresses.
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';

/** Addresses that never belong to a public website: special-purpose ranges from the IANA
 *  IPv4 and IPv6 registries (RFC 6890 and updates). */
const NON_PUBLIC = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) NON_PUBLIC.addSubnet(network, prefix, 'ipv4');
for (const [network, prefix] of [
  ['::', 128], ['::1', 128], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64],
  ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8],
] as const) NON_PUBLIC.addSubnet(network, prefix, 'ipv6');
// No ::ffff:0:0/96 rule: BlockList also checks IPv4 addresses against IPv4-mapped IPv6 rules,
// so that rule would block all of IPv4. Mapped addresses are unpacked in isPublicAddress.

/** IPv6 forms that embed an IPv4 address (mapped ::ffff:a.b.c.d, NAT64 64:ff9b::/96). */
function embeddedIpv4(address: string): string | null {
  const dotted = /^(?:::ffff:|64:ff9b::)(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (dotted) return dotted[1];
  const hex = /^(?:::ffff:|64:ff9b::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(address);
  if (!hex) return null;
  const high = parseInt(hex[1], 16), low = parseInt(hex[2], 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join('.');
}

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !NON_PUBLIC.check(address, 'ipv4');
  if (family !== 6) return false;
  const inner = embeddedIpv4(address);
  if (inner) return !NON_PUBLIC.check(inner, 'ipv4');
  if (/^::ffff:/i.test(address)) return false;
  return !NON_PUBLIC.check(address, 'ipv6');
}

export type HostCheck = 'public' | 'not-found' | 'not-public';

/** Resolves every A and AAAA address of `hostname`. Public only when all of them are.
 *  This stops names that point at internal addresses (such as localtest.me → 127.0.0.1).
 *  A name can still change what it resolves to later (DNS rebinding); only the component
 *  that fetches the page can rule that out. */
export async function checkPublicHost(hostname: string): Promise<HostCheck> {
  let addresses: { address: string }[];
  try {
    addresses = await lookup(hostname.replace(/\.$/, ''), { all: true, verbatim: true });
  } catch {
    return 'not-found';
  }
  if (!addresses.length) return 'not-found';
  return addresses.every(({ address }) => isPublicAddress(address)) ? 'public' : 'not-public';
}
