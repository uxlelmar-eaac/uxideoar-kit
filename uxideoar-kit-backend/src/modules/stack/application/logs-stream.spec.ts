import { sanitizeLogService } from './log-service.filter';
import { classify } from './logs-stream.use-case';

describe('sanitizeLogService', () => {
  it('vacio o all devuelve todos los servicios', () => {
    expect(sanitizeLogService('')).toEqual([]);
    expect(sanitizeLogService('all')).toEqual([]);
  });

  it('acepta los servicios reales de compose', () => {
    expect(sanitizeLogService('backend')).toEqual(['backend']);
    expect(sanitizeLogService('voice-clone')).toEqual(['voice-clone']);
  });

  it('ignora cadenas desconocidas (jamás llegan sin validar a spawn)', () => {
    expect(sanitizeLogService('; rm -rf /')).toEqual([]);
    expect(sanitizeLogService('unknown-service')).toEqual([]);
  });
});

describe('classify', () => {
  it('separa contenedor y línea de compose logs', () => {
    const line = classify('uxideoar-kit-backend    | Nest arrancó');
    expect(line.service).toBe('backend');
    expect(line.line).toBe('Nest arrancó');
  });

  it('clasifica líneas sin prefijo como kit', () => {
    const line = classify('Attaching to uxideoar-kit-db');
    expect(line.service).toBe('kit');
    expect(line.line).toBe('Attaching to uxideoar-kit-db');
  });
});
