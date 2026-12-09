import {
  evaluateComposeVersion,
  evaluateDiskSpace,
  evaluateHardwareTier,
  evaluateHostArch,
  isDoctorReady,
  parseComposeVersion,
} from './doctor-rules';

/** Reglas puras de doctor: umbrales de disco, versión de compose, arq., ready. */
describe('doctor-rules', () => {
  describe('evaluateDiskSpace', () => {
    it('>= 10 GB es ok', () => {
      const result = evaluateDiskSpace(11 * 1024 ** 3);
      expect(result.status).toBe('ok');
      expect(result.detail).toContain('GB libres');
    });

    it('entre 4 y 10 GB es warning con remedio', () => {
      const result = evaluateDiskSpace(5 * 1024 ** 3);
      expect(result.status).toBe('warning');
      expect(result.remediation).toBeTruthy();
    });

    it('< 4 GB es error con remedio', () => {
      const result = evaluateDiskSpace(2 * 1024 ** 3);
      expect(result.status).toBe('error');
      expect(result.remediation).toBeTruthy();
    });

    it('medición fallida (-1) es warning, jamás error', () => {
      expect(evaluateDiskSpace(-1).status).toBe('warning');
    });
  });

  describe('evaluateComposeVersion', () => {
    it('acepta 2.20 y superiores, con o sin prefijo v', () => {
      expect(evaluateComposeVersion('v2.39.2').status).toBe('ok');
      expect(evaluateComposeVersion('2.20.0').status).toBe('ok');
      expect(evaluateComposeVersion('2.35.1-dev').status).toBe('ok');
    });

    it('rechaza versiones anteriores a 2.20 con remedio', () => {
      const result = evaluateComposeVersion('2.5.0');
      expect(result.status).toBe('error');
      expect(result.remediation).toBeTruthy();
    });

    it('reporta error si no puede interpretar la salida', () => {
      expect(evaluateComposeVersion('').status).toBe('error');
      expect(evaluateComposeVersion('git@github.com:...').status).toBe('error');
    });
  });

  describe('parseComposeVersion', () => {
    it('extrae la tripleta de versión', () => {
      expect(parseComposeVersion('v2.39.2')).toEqual([2, 39, 2]);
      expect(parseComposeVersion('Docker Compose version 2.30.3')).toEqual([
        2, 30, 3,
      ]);
    });
  });

  describe('evaluateHostArch', () => {
    it('arm64 es ok e informa las limitaciones de perfiles', () => {
      const result = evaluateHostArch('arm64', 'darwin');
      expect(result.status).toBe('ok');
      expect(result.detail).toContain('motion y gpu');
    });

    it('x64 soporta todos los perfiles', () => {
      expect(evaluateHostArch('x64', 'linux').status).toBe('ok');
    });

    it('arquitecturas desconocidas generan warning', () => {
      expect(evaluateHostArch('riscv64', 'linux').status).toBe('warning');
    });
  });

  describe('isDoctorReady', () => {
    const check = (status: string, required: boolean) => ({
      id: 'x',
      label: 'x',
      status: status as 'ok' | 'warning' | 'error' | 'off',
      required,
      detail: '',
    });

    it('es ready cuando ningún check requerido está en error', () => {
      expect(isDoctorReady([check('ok', true), check('warning', false)])).toBe(
        true,
      );
      expect(isDoctorReady([check('error', false)])).toBe(true);
    });

    it('no es ready si un check requerido está en error', () => {
      expect(isDoctorReady([check('ok', true), check('error', true)])).toBe(
        false,
      );
    });
  });

  describe('evaluateHardwareTier', () => {
    it('asigna basic a equipos con poca RAM o pocos núcleos', () => {
      const hw = evaluateHardwareTier({
        cpuCores: 2,
        ramGb: 4,
        diskFreeGb: 20,
        arch: 'x64',
        platform: 'win32',
        hasNvidiaGpu: false,
      });
      expect(hw.tier).toBe('basic');
      expect(hw.recommendedProfiles).toEqual(['worker']);
      expect(hw.ffmpegPreset).toBe('veryfast');
    });

    it('asigna standard a equipos de 8 GB y 4 núcleos', () => {
      const hw = evaluateHardwareTier({
        cpuCores: 4,
        ramGb: 8,
        diskFreeGb: 25,
        arch: 'x64',
        platform: 'linux',
        hasNvidiaGpu: false,
      });
      expect(hw.tier).toBe('standard');
      expect(hw.recommendedProfiles).toEqual(['worker', 'motion', 'manim']);
    });

    it('asigna pro y videotoolbox en Apple Silicon de 16 GB', () => {
      const hw = evaluateHardwareTier({
        cpuCores: 8,
        ramGb: 16,
        diskFreeGb: 50,
        arch: 'arm64',
        platform: 'darwin',
        hasNvidiaGpu: false,
      });
      expect(hw.tier).toBe('pro');
      expect(hw.gpuVendor).toBe('apple');
      expect(hw.ffmpegEncoder).toBe('h264_videotoolbox');
      expect(hw.recommendedProfiles).not.toContain('motion');
    });

    it('asigna gpu y nvenc en Linux con NVIDIA', () => {
      const hw = evaluateHardwareTier({
        cpuCores: 12,
        ramGb: 32,
        diskFreeGb: 100,
        arch: 'x64',
        platform: 'linux',
        hasNvidiaGpu: true,
      });
      expect(hw.tier).toBe('gpu');
      expect(hw.ffmpegEncoder).toBe('h264_nvenc');
      expect(hw.recommendedProfiles).toContain('gpu');
    });
  });
});
