import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { _internal, isKnownNonEuModel, noteServedModel } from '../server/prowin/servedModel.ts'

describe('noteServedModel', () => {
  beforeEach(() => _internal.reset())
  afterEach(() => vi.restoreAllMocks())

  it('logs the served model once per policy and again when it changes', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    noteServedModel('policy/prowin-layout-gen', 'bedrock/claude-sonnet-5-5@eu-central-1')
    noteServedModel('policy/prowin-layout-gen', 'bedrock/claude-sonnet-5-5@eu-central-1')
    noteServedModel('policy/prowin-layout-gen', 'azure/gpt-6.2-sol@germanywestcentral')
    expect(log).toHaveBeenCalledTimes(2)
    expect(log.mock.calls[1]?.[0]).toContain('azure/gpt-6.2-sol@germanywestcentral')
  })

  it('warns when a policy falls back to a known non-EU deployment', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    noteServedModel('policy/prowin-layout-gen', 'anthropic/claude-opus-5-5')
    expect(warn.mock.calls[0]?.[0]).toMatch(/not an EU deployment/)
  })

  it('ignores a missing model field', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    noteServedModel('policy/x', undefined)
    expect(log).not.toHaveBeenCalled()
  })

  it('classifies the known catalog entries', () => {
    expect(isKnownNonEuModel('openai/gpt-6.2')).toBe(true)
    expect(isKnownNonEuModel('bedrock/claude-opus-5-5@eu-west-2')).toBe(true)
    expect(isKnownNonEuModel('bedrock/claude-opus-5-5@eu-central-1')).toBe(false)
    expect(isKnownNonEuModel('vertex/claude-sonnet-5-5@eu')).toBe(false)
  })
})
