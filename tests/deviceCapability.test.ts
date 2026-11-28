import { describe, expect, it } from 'vitest';
import { assessDevice, parseChrome, type DeviceEnv } from '../src/services/ai/deviceCapabilityService';

const CHROME_DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36';
const env = (o: Partial<DeviceEnv> = {}): DeviceEnv => ({
  userAgent: CHROME_DESKTOP, isMobile: false, deviceMemoryGB: 8, hardwareConcurrency: 8,
  probeLocalModel: async () => 'available', estimateStorage: async () => null, ...o,
});

describe('deviceCapabilityService', () => {
  it('parses Chrome and rejects Edge', () => {
    expect(parseChrome(CHROME_DESKTOP)).toEqual({ isChrome: true, major: 141 });
    expect(parseChrome(CHROME_DESKTOP + ' Edg/141.0').isChrome).toBe(false);
  });
  it('Scenario D: unsupported browser never probes the model', async () => {
    let probed = false;
    const r = await assessDevice(env({ userAgent: 'Mozilla/5.0 Firefox/130.0', probeLocalModel: async () => ((probed = true), 'available') }));
    expect(r.localModelStatus).toBe('unsupported-browser');
    expect(probed).toBe(false);
  });
  it('Chrome < 139 is unsupported', async () => {
    expect((await assessDevice(env({ userAgent: CHROME_DESKTOP.replace('141', '130') }))).localModelStatus).toBe('unsupported-browser');
  });
  it('Scenario C: no GPU info never disables local AI; Chrome availability() decides', async () => {
    const r = await assessDevice(env({ deviceMemoryGB: 8, hardwareConcurrency: 8, probeLocalModel: async () => 'downloadable' }));
    expect(r.localModelStatus).toBe('downloadable');
  });
  it('Scenario B: low-spec hints are advisory; the probe result is still authoritative', async () => {
    const r = await assessDevice(env({ deviceMemoryGB: 4, hardwareConcurrency: 2, probeLocalModel: async () => 'unavailable' }));
    expect(r.hardwareEstimate).toBe('cpu-path-unlikely');
    expect(r.localModelStatus).toBe('unavailable');
    const r2 = await assessDevice(env({ deviceMemoryGB: 4, hardwareConcurrency: 2, probeLocalModel: async () => 'available' }));
    expect(r2.localModelStatus).toBe('available'); // e.g. a strong GPU on a low-RAM machine
  });
});
