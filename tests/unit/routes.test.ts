import { describe, expect, it } from 'vitest'
import { freeRoutesFrom, imageRoutesFrom, normalizeGateway, pinsPeers, routesFrom, type CatalogModel } from '@/lib/llm/antseed'
import { cleanName, modelKey } from '@/lib/llm/models'

const peer = (peerId: string, input: number, output: number, extra: object = {}) => ({
  peerId,
  serviceId: `svc-${peerId}`,
  protocols: ['openai-chat-completions'],
  inputUsdPerMillion: input,
  outputUsdPerMillion: output,
  health: { status: 'healthy' },
  ...extra,
})
const catalog: CatalogModel[] = [
  { id: 'deepseek-v4-1-flash', name: 'DeepSeek V4.1 Flash', peers: [peer('0xAA', 0.08, 0.33), peer('0xbb', 0, 0)] },
  { id: 'phala/qwen3.8-27b', peers: [peer('cc', 0.3, 1.5)] },
]

describe('names', () => {
  it('matches the picker label to the network id', () => {
    expect(modelKey('Qwen 3.8 27B')).toBe(modelKey('phala/qwen3.8-27b'))
    expect(modelKey('DeepSeek V4.1 Flash (free)')).toBe(modelKey('deepseek-v4-1-flash'))
  })
  it('keeps two versions of a model apart', () => {
    expect(modelKey('DeepSeek V4.1 Flash 1214')).not.toBe(modelKey('DeepSeek V4.1 Flash'))
  })
  it('drops "(free)", which the gateway does not understand', () => expect(cleanName('GLM 5.3 Flash (free)')).toBe('GLM 5.3 Flash'))
  it('adds /v1 only when it is missing', () => {
    expect(normalizeGateway('https://gateway.example.com/')).toBe('https://gateway.example.com/v1')
    expect(normalizeGateway('http://localhost:8379/v1')).toBe('http://localhost:8379/v1')
  })
})

describe('routesFrom', () => {
  const wanted = ['Qwen 3.8 27B', 'DeepSeek V4.1 Flash (free)', 'Not On The Network']
  it('keeps the wanted order and tries a free seller before auto-routing', () => {
    expect(routesFrom(catalog, wanted)).toEqual(['phala/qwen3.8-27b', 'bb@svc-0xbb', 'deepseek-v4-1-flash'])
  })
  it('pins every route under a price cap, so nothing can fail over to someone dearer', () => {
    expect(routesFrom(catalog, wanted, 0.5)).toEqual(['bb@svc-0xbb', 'aa@svc-0xAA'])
  })
  it('uses only free sellers at zero', () => expect(routesFrom(catalog, wanted, 0)).toEqual(['bb@svc-0xbb']))
  it('ignores sellers with no price, and free tiers this gateway cannot use', () => {
    const odd: CatalogModel[] = [
      { id: 'm', peers: [peer('11', 0, 0, { outputUsdPerMillion: null }), peer('22', 0, 0, { freeTier: { base: { stakersOnly: true } } }), peer('33', 0, 0, { protocols: ['openai-images'] })] },
    ]
    expect(routesFrom(odd, ['m'], 0)).toEqual([])
  })
})

describe('freeRoutesFrom', () => {
  it('takes every seller who gives it to anyone, and nobody else', () => {
    const models: CatalogModel[] = [
      { id: 'glm-5-3-flash', peers: [peer('11', 0, 0), peer('22', 0, 0.1), peer('33', 0, 0, { freeTier: { base: { stakersOnly: true } } })] },
      { id: 'GLM 5.3 Flash (free)', peers: [peer('44', 0, 0), peer('55', 0, 0, { outputUsdPerMillion: null })] },
    ]
    expect(freeRoutesFrom(models, ['GLM 5.3 Flash', 'Not On The Network'])).toEqual(['11@svc-11', '44@svc-44'])
  })
})

describe('imageRoutesFrom', () => {
  const image = (peerId: string, max: number | null) => ({ peerId, serviceId: 's', protocols: ['openai-images'], minImageUsdPerImage: 0, maxImageUsdPerImage: max })
  const models: CatalogModel[] = [{ id: 'cogview-3-flash', peers: [image('p1', 0.02), image('p2', 0), image('p3', null)] }]
  // "From $0" is not free: the cap has to hold for the dearest picture they might send.
  it('judges a seller by its highest price', () => expect(imageRoutesFrom(models, ['CogView 3 Flash'], 0)).toEqual(['p2@s']))
  it('puts the cheapest first when paying is allowed', () => expect(imageRoutesFrom(models, ['cogview-3-flash'], 0.05)).toEqual(['p2@s', 'p1@s']))
})

describe('pinning', () => {
  it('names a seller only on our own gateway', () => {
    expect(pinsPeers('http://127.0.0.1:8379/v1')).toBe(true)
    expect(pinsPeers('http://localhost:8379/v1')).toBe(true)
    expect(pinsPeers('https://gateway.loops.house/v1')).toBe(false)
  })

  it('sends a bare model name to a gateway that does not take sellers', () => {
    expect(routesFrom(catalog, ['DeepSeek V4.1 Flash'], undefined, false)).toEqual(['deepseek-v4-1-flash'])
    expect(imageRoutesFrom([{ id: 'lustify-v8', peers: [{ peerId: '0xab', serviceId: 'lustify-v8', maxImageUsdPerImage: 0.005 }] }], ['lustify-v8'], 0.006, false)).toEqual(['lustify-v8'])
  })

  it('still leaves out a model priced over the cap', () => {
    expect(imageRoutesFrom([{ id: 'lustify-v8', peers: [{ peerId: '0xab', serviceId: 'lustify-v8', maxImageUsdPerImage: 0.05 }] }], ['lustify-v8'], 0.006, false)).toEqual([])
  })
})
