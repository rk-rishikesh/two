import { lookup, type LookupAddress } from 'node:dns'
import { get } from 'node:https'
import { BlockList, isIP } from 'node:net'

/**
 * Downloads a link that a stranger chose. An image seller could answer with an address inside our
 * own network, so the check happens on the address actually being connected to, not on the name.
 */

const internal = new BlockList()
for (const [network, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3],
] as const) {
  internal.addSubnet(network, prefix, 'ipv4')
}
// These carry an IPv4 address inside them, so they could smuggle an internal one past the list above.
for (const [network, prefix] of [['2001::', 32], ['2001:db8::', 32], ['2002::', 16]] as const) internal.addSubnet(network, prefix, 'ipv6')
const global6 = new BlockList()
global6.addSubnet('2000::', 3, 'ipv6')

export function isPublicAddress(address: string): boolean {
  const family = isIP(address)
  if (family === 4) return !internal.check(address, 'ipv4')
  return family === 6 && global6.check(address, 'ipv6') && !internal.check(address, 'ipv6')
}

type LookupCallback = (error: Error | null, address: string | LookupAddress[], family?: number) => void

function publicOnly(hostname: string, options: { all?: boolean }, callback: LookupCallback) {
  lookup(hostname, { all: true }, (error, addresses) => {
    if (error) return callback(error, [])
    const allowed = addresses.filter(({ address }) => isPublicAddress(address))
    if (!allowed.length) return callback(new Error('That link does not lead to a public address'), [])
    if (options.all) callback(null, allowed)
    else callback(null, allowed[0].address, allowed[0].family)
  })
}

export function downloadPublic(link: string, { maxBytes = 20_000_000, timeoutMs = 30_000 } = {}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const url = new URL(link)
    // A numeric host would skip the lookup, and with it the check.
    if (url.protocol !== 'https:' || url.port || url.username || isIP(url.hostname.replace(/^\[|\]$/g, ''))) {
      return reject(new Error('That link is not a plain https address'))
    }
    const request = get(url, { lookup: publicOnly as never, signal: AbortSignal.timeout(timeoutMs) }, (response) => {
      // Redirects are not followed.
      if (response.statusCode !== 200) {
        response.resume()
        return reject(new Error(`Download answered ${response.statusCode}`))
      }
      const chunks: Buffer[] = []
      let size = 0
      response.on('data', (chunk: Buffer) => {
        size += chunk.length
        if (size > maxBytes) request.destroy(new Error('That file is too large'))
        else chunks.push(chunk)
      })
      response.on('end', () => resolve(Buffer.concat(chunks)))
      response.on('error', reject)
    })
    request.on('error', reject)
  })
}
