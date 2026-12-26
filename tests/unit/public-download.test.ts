import { describe, expect, it } from 'vitest'
import { downloadPublic, isPublicAddress } from '@/lib/public-download'

describe('isPublicAddress', () => {
  it.each(['8.8.8.8', '1.1.1.1', '172.15.0.1', '172.32.0.1', '2606:4700:4700::1111'])('allows %s', (address) => expect(isPublicAddress(address)).toBe(true))
  it.each([
    '127.0.0.1', '0.0.0.0', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '100.64.0.1', '224.0.0.1', '255.255.255.255',
    '169.254.169.254', // cloud credentials live here
    '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1', '64:ff9b::7f00:1', '2002:7f00:1::', '2001:0:7f00:1::',
    'localhost', '',
  ])('refuses %s', (address) => expect(isPublicAddress(address)).toBe(false))
})

describe('downloadPublic', () => {
  it.each([
    'http://example.com/a.png', 'file:///etc/passwd', 'https://127.0.0.1/a.png', 'https://[::1]/a.png', 'https://169.254.169.254/latest/meta-data',
    'https://2130706433/a.png', 'https://0x7f.1/a.png', 'https://example.com:8080/a.png', 'https://user@example.com/a.png',
  ])('refuses %s', async (link) => {
    await expect(downloadPublic(link)).rejects.toThrow('not a plain https address')
  })
  it('refuses a name that leads home', async () => {
    await expect(downloadPublic('https://localhost/a.png')).rejects.toThrow('does not lead to a public address')
  })
})
